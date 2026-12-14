ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance','award_win','release_published','chart_entry','chart_top10','chart_number1','cert_silver','cert_gold','cert_platinum','cert_2x_platinum','cert_5x_platinum','cert_diamond','jam_session'));

REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.jam_session_outcomes FROM PUBLIC,anon,authenticated;
DROP POLICY IF EXISTS "System can insert outcomes" ON public.jam_session_outcomes;

-- Require a newly settled outcome and a completed session; historical
-- outcomes are excluded because the former insert policy was permissive.
CREATE OR REPLACE FUNCTION private.capture_jam_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status::text IS DISTINCT FROM 'completed' OR OLD.status::text IS DISTINCT FROM 'active' THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT o.participant_id,'jam_session',NEW.id,
 100+floor(1.5*greatest(0,least(100,coalesce(o.performance_rating,0))))::integer,now()
 FROM public.jam_session_outcomes o
 JOIN public.profiles p ON p.id=o.participant_id
 WHERE o.session_id=NEW.id AND o.xp_earned>0
 AND o.created_at>=TG_ARGV[0]::timestamptz
 AND p.deleted_at IS NULL
 AND (NEW.host_id=o.participant_id OR EXISTS (
 SELECT 1 FROM public.jam_session_participants j
 WHERE j.jam_session_id=NEW.id AND j.profile_id=o.participant_id))
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_jam_career_xp() FROM PUBLIC,anon,authenticated;
DO $install$
BEGIN
 EXECUTE format('CREATE TRIGGER capture_jam_career_xp AFTER UPDATE OF status ON public.jam_sessions FOR EACH ROW EXECUTE FUNCTION private.capture_jam_career_xp(%L)',clock_timestamp()::text);
END $install$;
