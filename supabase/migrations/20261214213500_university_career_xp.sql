ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed'));

-- Restrict direct writes before treating attendance rows as reward evidence.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.player_university_attendance FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capture_university_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.xp_earned<=0 OR NEW.was_locked_out IS DISTINCT FROM false THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT e.profile_id,'university_attendance',NEW.id,
 greatest(25,least(200,round(NEW.xp_earned::numeric/2)::integer)),coalesce(NEW.created_at,now())
 FROM public.player_university_enrollments e JOIN public.university_courses c ON c.id=e.course_id
 WHERE e.id=NEW.enrollment_id AND e.status IN ('enrolled','in_progress')
 AND c.skill_slug ~ '^(instruments_|songwriting_|performance_|production_|music_|vocals_|dj_|guitar$|bass$|drums$|vocals$|performance$|basic_keyboard$|basic_rapping$)'
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_university_career_xp() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_university_career_xp ON public.player_university_attendance;
CREATE TRIGGER capture_university_career_xp AFTER INSERT ON public.player_university_attendance
FOR EACH ROW EXECUTE FUNCTION private.capture_university_career_xp();

-- Award course completion only in the service-owned attendance transaction,
-- after the existing RPC has successfully completed the enrollment.
-- Preserve the current implementation and its permission checks.
CREATE OR REPLACE FUNCTION private.capture_university_completion_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NEW.status IS DISTINCT FROM 'completed'
 OR OLD.status IS NOT DISTINCT FROM 'completed' OR NEW.actual_completion_date IS NULL THEN RETURN NEW; END IF;
 IF NOT EXISTS (
 SELECT 1 FROM public.player_university_attendance a JOIN public.career_xp_events x
 ON x.source_id=a.id AND x.source_type='university_attendance' AND x.profile_id=NEW.profile_id
 WHERE a.enrollment_id=NEW.id
 ) THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 VALUES(NEW.profile_id,'university_completed',NEW.id,500,NEW.actual_completion_date)
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_university_completion_career_xp() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_university_completion_career_xp ON public.player_university_enrollments;
CREATE TRIGGER capture_university_completion_career_xp AFTER UPDATE OF status ON public.player_university_enrollments
FOR EACH ROW EXECUTE FUNCTION private.capture_university_completion_career_xp();
