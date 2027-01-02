DO $mig$
DECLARE
  v_def text;
  v_old text := $o$WHERE profile_id = p_profile_id AND status = 'in_progress' AND (p_activity_id IS NULL OR id <> p_activity_id) LIMIT 1;$o$;
  v_new text := $n$WHERE profile_id = p_profile_id AND status = 'in_progress' AND scheduled_end > v_start AND (p_activity_id IS NULL OR id <> p_activity_id) LIMIT 1;$n$;
BEGIN
  SELECT pg_get_functiondef('public.start_songwriting_session(uuid,uuid,integer,text,text,uuid)'::regprocedure) INTO v_def;
  IF position(v_new in v_def) > 0 THEN
    RETURN; -- already ignores activities that have ended
  END IF;
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'start_songwriting_session: expected in-progress activity check not found';
  END IF;
  -- An activity left as in_progress after its end time is stale and must not block a new session.
  EXECUTE replace(v_def, v_old, v_new);
END;
$mig$;