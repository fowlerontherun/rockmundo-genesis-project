-- Prevent browser-created sessions from manufacturing elapsed time and XP.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.songwriting_sessions FROM PUBLIC,anon,authenticated;
DROP POLICY IF EXISTS "Users can create their own songwriting sessions" ON public.songwriting_sessions;

-- Patch only the verified legacy worker shape; do not overwrite newer implementations.
DO $patch$
DECLARE body text; patched text;
BEGIN
 SELECT pg_get_functiondef('public.auto_complete_songwriting_sessions()'::regprocedure) INTO body;
 IF strpos(body,'ss.user_id,')=0 OR strpos(body,'WHERE user_id = v_session.user_id')=0
 OR strpos(body,'LIMIT 1;')=0 THEN
 RAISE EXCEPTION 'Songwriting worker changed: review character attribution patch';
 END IF;
 patched:=replace(body,'ss.user_id,','ss.user_id, ss.profile_id,');
 patched:=replace(patched,'WHERE user_id = v_session.user_id','WHERE user_id = v_session.user_id AND id = v_session.profile_id');
 EXECUTE patched;
END $patch$;

CREATE OR REPLACE FUNCTION private.capture_timed_songwriting_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.completed_at IS NOT NULL OR NEW.completed_at IS NULL
 OR NEW.auto_completed IS DISTINCT FROM true
 OR NEW.profile_id IS NULL OR NEW.effort_hours IS NULL
 OR NEW.effort_hours NOT IN (1,2,4)
 OR NEW.locked_until IS NULL OR NEW.completed_at<NEW.locked_until
 OR NEW.session_start IS NULL
 OR NEW.locked_until<NEW.session_start+make_interval(hours=>NEW.effort_hours)-interval '1 minute'
 OR coalesce(NEW.xp_earned,0)<=0 THEN RETURN NEW; END IF;
 IF EXISTS (SELECT 1 FROM private.first_song_starter_receipts r WHERE r.session_id=NEW.id) THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT p.id,'songwriting_session',NEW.id,NEW.effort_hours*50,NEW.completed_at
 FROM public.profiles p JOIN public.songwriting_projects s ON s.profile_id=p.id AND s.user_id=p.user_id
 WHERE p.id=NEW.profile_id AND p.user_id=NEW.user_id AND s.id=NEW.project_id
 AND p.deleted_at IS NULL
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_timed_songwriting_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_timed_songwriting_career_xp AFTER UPDATE OF completed_at ON public.songwriting_sessions
FOR EACH ROW EXECUTE FUNCTION private.capture_timed_songwriting_career_xp();
