ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance','award_win'));

-- The existing BEFORE status trigger seals the snapshot; collect only after
-- the show actually transitions to completed. Never infer band recipients
-- from today's membership or award submitter.
CREATE OR REPLACE FUNCTION private.capture_award_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT w.profile_id,'award_win',w.id,3000,coalesce(w.won_at,s.captured_at)
 FROM public.award_settlement_snapshots s
 JOIN public.award_wins w ON w.award_show_id=s.award_show_id
 JOIN public.profiles p ON p.id=w.profile_id
 JOIN auth.users u ON u.id=p.user_id
 WHERE s.award_show_id=NEW.id AND w.band_id IS NULL
 AND p.deleted_at IS NULL AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
 AND EXISTS (SELECT 1 FROM jsonb_array_elements(s.winners) a WHERE a->>'id'=w.id::text)
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_award_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_award_career_xp AFTER UPDATE OF status ON public.award_shows
FOR EACH ROW WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed')
EXECUTE FUNCTION private.capture_award_career_xp();
