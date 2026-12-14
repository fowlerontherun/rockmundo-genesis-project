-- Freeze evidence once, without using current band membership.
CREATE TABLE public.career_release_contributors (
 release_id uuid NOT NULL REFERENCES public.releases(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 recording_session_id uuid NOT NULL,
 captured_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(release_id,profile_id)
);
ALTER TABLE public.career_release_contributors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.career_release_contributors FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.career_release_contributors TO authenticated;
CREATE POLICY career_release_contributors_own ON public.career_release_contributors FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=profile_id AND p.user_id=(SELECT auth.uid())));

CREATE TABLE private.career_release_contributor_snapshots (
 release_id uuid PRIMARY KEY REFERENCES public.releases(id) ON DELETE CASCADE,
 captured_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.career_release_contributor_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.career_release_contributor_snapshots FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capture_band_release_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_release public.releases%ROWTYPE;
BEGIN
 IF NEW.status IS DISTINCT FROM 'completed' OR NEW.finished_at IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO v_release FROM public.releases WHERE id=NEW.release_id
 AND band_id IS NOT NULL AND release_status='released' FOR UPDATE;
 IF NOT FOUND OR lower(v_release.release_type) NOT IN ('single','ep','album') THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM private.career_release_contributor_snapshots WHERE release_id=v_release.id) THEN
 -- Exact versioned takes are attributable. For standard recordings use
 -- the latest verified receipt preceding release, not subsequent re-recordings.
 WITH tracks AS (
 SELECT DISTINCT s.id,s.source_recording_session_id
 FROM public.release_songs rs JOIN public.songs s ON s.id=rs.song_id
 WHERE rs.release_id=v_release.id AND s.band_id=v_release.band_id
 ), verified AS (
 SELECT t.id, rec.session_id FROM tracks t
 JOIN LATERAL (
 SELECT q.session_id FROM private.recording_completion_receipts q
 WHERE q.band_id=v_release.band_id AND q.funding_evidence='paid'
 AND q.completed_at<=v_release.release_date
 AND ((t.source_recording_session_id IS NOT NULL AND q.session_id=t.source_recording_session_id)
 OR (t.source_recording_session_id IS NULL AND q.song_id=t.id))
 ORDER BY q.completed_at DESC,q.session_id LIMIT 1
 ) rec ON true
 )
 INSERT INTO public.career_release_contributors(release_id,profile_id,recording_session_id)
 SELECT DISTINCT ON(g.profile_id) v_release.id,g.profile_id,g.session_id
 FROM verified v JOIN public.recording_xp_grants g ON g.session_id=v.session_id
 JOIN public.profiles p ON p.id=g.profile_id
 WHERE g.xp_amount>0 AND p.user_id IS NOT NULL AND p.deleted_at IS NULL
 ORDER BY g.profile_id,g.session_id
 ON CONFLICT DO NOTHING;
 -- Do not seal an empty snapshot: legacy evidence may need reconciliation.
 IF EXISTS(SELECT 1 FROM public.career_release_contributors WHERE release_id=v_release.id) THEN
 INSERT INTO private.career_release_contributor_snapshots(release_id) VALUES(v_release.id) ON CONFLICT DO NOTHING;
 END IF;
 END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT c.profile_id,'release_published',v_release.id,
 CASE lower(v_release.release_type) WHEN 'single' THEN 500 WHEN 'ep' THEN 1000 WHEN 'album' THEN 2000 END,NEW.finished_at
 FROM public.career_release_contributors c WHERE c.release_id=v_release.id
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_band_release_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_band_release_career_xp AFTER UPDATE OF status ON public.daily_release_sales_claims
FOR EACH ROW WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed')
EXECUTE FUNCTION private.capture_band_release_career_xp();
