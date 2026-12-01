-- Rollback-only test of protected starter evidence at recording settlement.
-- This does not redeem an actual pass or test the booking RPC.
DO $test$
DECLARE
  src public.recording_sessions;
  sid uuid := gen_random_uuid();
  pid uuid := gen_random_uuid();
  wid uuid := gen_random_uuid();
  claim uuid;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.role','service_role',true);
    SELECT r.* INTO src FROM public.recording_sessions r
      JOIN public.profiles p ON p.id=r.profile_id AND p.user_id=r.user_id
      WHERE r.band_id IS NULL AND r.status='completed'
      AND p.deleted_at IS NULL AND p.died_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM private.first_song_starter_receipts q WHERE q.user_id=r.user_id)
      ORDER BY r.id LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'No eligible solo reference'; END IF;
    INSERT INTO public.recording_sessions(id,user_id,profile_id,studio_id,song_id,
      duration_hours,total_cost,status,scheduled_start,scheduled_end,recording_type,recording_version,quality_improvement)
    VALUES(sid,src.user_id,src.profile_id,src.studio_id,src.song_id,4,0,'scheduled',
      now()-interval '5 hours',now()-interval '1 hour','demo','standard',0);
    IF public.get_recording_starter_rehearsal_percent(sid) IS DISTINCT FROM 40 THEN
      RAISE EXCEPTION 'Missing drink evidence accepted';
    END IF;
    INSERT INTO private.first_song_starter_receipts(user_id,profile_id,project_id,session_id,
      reserved_at,writing_completed_at,rehearsed_song_id,drink_used_at,recording_booking_id,pass_used_at)
    VALUES(src.user_id,src.profile_id,pid,wid,now()-interval '7 hours',now()-interval '6 hours',
      src.song_id,now()-interval '6 hours',sid,now()-interval '5 hours');
    IF public.get_recording_starter_rehearsal_percent(sid) IS DISTINCT FROM 100 THEN
      RAISE EXCEPTION 'Protected drink evidence did not give full rehearsal';
    END IF;
    UPDATE private.first_song_starter_receipts SET drink_used_at=now() WHERE user_id=src.user_id;
    IF public.get_recording_starter_rehearsal_percent(sid) IS DISTINCT FROM 40 THEN
      RAISE EXCEPTION 'Late drink was accepted';
    END IF;
    UPDATE private.first_song_starter_receipts SET drink_used_at=now()-interval '6 hours' WHERE user_id=src.user_id;
    claim:=public.claim_recording_completion(sid);
    IF claim IS NULL OR public.finalize_recording_completion(sid,claim) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Free starter recording failed finalization';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM private.recording_completion_receipts q
      WHERE q.session_id=sid AND q.funding_evidence='starter_pass' AND q.xp_grant_count=0)
      THEN RAISE EXCEPTION 'Starter receipt not recognized'; END IF;
    IF EXISTS(SELECT 1 FROM public.booking_payments WHERE booking_type='recording' AND booking_id=sid)
      THEN RAISE EXCEPTION 'Unexpected payment for starter session'; END IF;
    IF public.finalize_recording_completion(sid,claim) IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Duplicate starter finalization accepted'; END IF;
    RAISE EXCEPTION 'rollback successful starter assertions' USING ERRCODE='PZ001';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;
  IF EXISTS(SELECT 1 FROM public.recording_sessions WHERE id=sid)
    OR EXISTS(SELECT 1 FROM private.recording_completion_receipts WHERE session_id=sid)
    OR EXISTS(SELECT 1 FROM private.first_song_starter_receipts WHERE project_id=pid)
    OR EXISTS(SELECT 1 FROM public.booking_payments WHERE booking_id=sid)
    THEN RAISE EXCEPTION 'Starter fixture escaped rollback'; END IF;
END $test$;
