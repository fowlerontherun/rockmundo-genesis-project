ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance','award_win','release_published','chart_entry','chart_top10','chart_number1','cert_silver','cert_gold','cert_platinum','cert_2x_platinum','cert_5x_platinum','cert_diamond'));

-- National certifications already implement market-specific unit thresholds.
-- Each career milestone is earned once per release across all markets.
CREATE OR REPLACE FUNCTION private.capture_certification_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_xp integer;
BEGIN
 v_xp:=CASE NEW.tier WHEN 'silver' THEN 1000 WHEN 'gold' THEN 2500
 WHEN 'platinum' THEN 5000 WHEN '2x_platinum' THEN 7500
 WHEN '5x_platinum' THEN 10000 WHEN 'diamond' THEN 10000 END;
 IF v_xp IS NULL OR NEW.equivalent_units<NEW.threshold THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT (array_agg(s.profile_id))[1],'cert_'||NEW.tier,r.id,v_xp,NEW.awarded_at
 FROM public.releases r JOIN public.release_songs rs ON rs.release_id=r.id
 LEFT JOIN public.songs s ON s.id=rs.song_id
 LEFT JOIN public.profiles p ON p.id=s.profile_id
 WHERE r.id=NEW.release_id AND r.band_id IS NULL AND r.release_status='released'
 AND r.release_type=NEW.release_type
 GROUP BY r.id
 HAVING count(*)>0 AND count(DISTINCT s.profile_id)=1
 AND bool_and(coalesce(p.user_id=r.user_id AND s.band_id IS NULL AND p.deleted_at IS NULL,false))
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_certification_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_certification_career_xp AFTER INSERT ON public.national_record_certifications
FOR EACH ROW EXECUTE FUNCTION private.capture_certification_career_xp();
