ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance','award_win','release_published'));

-- A completed sales worker receipt confirms the release reached commerce.
-- Use the same unambiguous solo catalogue ownership rule as award settlement.
CREATE OR REPLACE FUNCTION private.capture_solo_release_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM 'completed' OR NEW.finished_at IS NULL THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT (array_agg(s.profile_id))[1],'release_published',r.id,
 CASE lower(r.release_type) WHEN 'single' THEN 500 WHEN 'ep' THEN 1000 WHEN 'album' THEN 2000 END,NEW.finished_at
 FROM public.releases r JOIN public.release_songs rs ON rs.release_id=r.id
 LEFT JOIN public.songs s ON s.id=rs.song_id
 LEFT JOIN public.profiles p ON p.id=s.profile_id
 WHERE r.id=NEW.release_id AND r.release_status='released' AND r.band_id IS NULL
 AND lower(r.release_type) IN ('single','ep','album')
 GROUP BY r.id,r.release_type
 HAVING count(*)>0 AND count(DISTINCT s.profile_id)=1
 AND bool_and(coalesce(p.user_id=r.user_id AND s.band_id IS NULL AND p.deleted_at IS NULL,false))
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_solo_release_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_solo_release_career_xp AFTER UPDATE OF status ON public.daily_release_sales_claims
FOR EACH ROW WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed')
EXECUTE FUNCTION private.capture_solo_release_career_xp();
