-- #4858: rollback-only smoke test, for staging or a quiet live environment.
-- No fixture accounts, activity rows, payments, recordings or receipts persist.
-- Does not invoke the recording Edge Function or external audio generation.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
DO $test$
DECLARE
  u uuid:=gen_random_uuid();
  p uuid;
  pr uuid;
  sid uuid;
  song uuid;
  studio uuid;
  city uuid;
  start_at timestamptz:=date_trunc('day',now())+interval '10 days 8 hours';
  cash_before bigint;
  receipt jsonb;
  booking jsonb;
  replay jsonb;
  book_id uuid;
  booking_key text:='starter-test-'||u::text;
BEGIN
  IF EXISTS(SELECT 1 FROM public.songwriting_sessions WHERE session_end IS NULL AND locked_until<=now()) THEN RAISE EXCEPTION 'test_requires_no_other_due_sessions'; END IF;
  SELECT id,city_id INTO studio,city FROM public.city_studios cs WHERE cs.company_id IS NULL
    AND NOT coalesce(cs.is_company_owned,false) AND coalesce(cs.minimum_booking_hours,4)<=4
    AND NOT EXISTS(SELECT 1 FROM public.recording_sessions r WHERE r.studio_id=cs.id AND r.status IN ('scheduled','in_progress') AND r.scheduled_start<start_at+interval '4 hours' AND r.scheduled_end>start_at) LIMIT 1;
  IF studio IS NULL THEN RAISE EXCEPTION 'no_test_studio'; END IF;
  INSERT INTO auth.users(id,email,created_at,updated_at,raw_user_meta_data,raw_app_meta_data)
    VALUES(u,'rollback-'||u::text||'@example.invalid',now(),now(),jsonb_build_object('username','Test'||substr(u::text,1,8)),'{}');
  SELECT id INTO p FROM public.profiles WHERE user_id=u LIMIT 1;
  IF p IS NULL THEN RAISE EXCEPTION 'signup_did_not_create_profile'; END IF;
  UPDATE public.profiles SET current_city_id=city,is_active=true,cash=0 WHERE id=p;
  PERFORM set_config('request.jwt.claim.sub',u::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  IF auth.uid() IS DISTINCT FROM u THEN RAISE EXCEPTION 'test_auth_mismatch'; END IF;
  INSERT INTO public.songwriting_projects(user_id,profile_id,title,status,genres,lyrics,music_progress,lyrics_progress,sessions_completed,is_locked)
    VALUES(u,p,'Rollback starter smoke test','draft',ARRAY['Rock'],'First song',0,0,0,false) RETURNING id INTO pr;
  receipt:=public.start_songwriting_session(p,pr,1,'balanced','test-'||u::text,NULL);
  sid:=(receipt->>'session_id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM private.first_song_starter_receipts WHERE user_id=u AND session_id=sid) THEN RAISE EXCEPTION 'starter_reservation_missing'; END IF;
  UPDATE public.songwriting_sessions SET locked_until=now()-interval '1 second' WHERE id=sid;
  PERFORM public.auto_complete_songwriting_sessions();
  IF NOT EXISTS(SELECT 1 FROM public.songwriting_projects WHERE id=pr AND music_progress=2000 AND lyrics_progress=2000 AND status='completed' AND sessions_completed=1) THEN RAISE EXCEPTION 'writing_not_complete'; END IF;
  PERFORM public.auto_complete_songwriting_sessions();
  IF NOT EXISTS(SELECT 1 FROM public.songwriting_projects WHERE id=pr AND sessions_completed=1) THEN RAISE EXCEPTION 'duplicate_writing_completion'; END IF;
  receipt:=public.skip_and_complete_songwriting_project_with_instruments(p,pr,'private',NULL);
  song:=(receipt->>'song_id')::uuid;
  receipt:=public.get_first_song_starter_rewards(p);
  IF receipt->>'songId' IS DISTINCT FROM song::text OR receipt->>'drinkAvailable' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'drink_not_available %',receipt; END IF;
  receipt:=public.redeem_first_song_rehearsal_drink(p,song);
  IF receipt->>'rehearsalPercent' IS DISTINCT FROM '100' OR receipt->>'passAvailable' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'rehearsal_or_pass_incorrect %',receipt; END IF;
  PERFORM public.redeem_first_song_rehearsal_drink(p,song);
  SELECT cash INTO cash_before FROM public.profiles WHERE id=p;
  booking:=public.confirm_recording_session_atomic(NULL,studio,'self-produce',song,4,'','standard','demo',0,start_at,start_at+interval '4 hours','starter',booking_key);
  book_id:=(booking->>'bookingId')::uuid;
  IF booking->>'totalCost' IS DISTINCT FROM '0' OR NOT EXISTS(SELECT 1 FROM public.booking_payments WHERE booking_id=book_id AND amount_minor=0) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p AND cash=cash_before) THEN RAISE EXCEPTION 'free_booking_incorrect %',booking; END IF;
  IF public.get_recording_starter_rehearsal_percent(book_id) IS DISTINCT FROM 100 THEN RAISE EXCEPTION 'recording_worker_readiness_not_100'; END IF;
  IF public.get_recording_starter_rehearsal_percent(gen_random_uuid()) IS DISTINCT FROM 40 THEN RAISE EXCEPTION 'normal_readiness_changed'; END IF;
  replay:=public.confirm_recording_session_atomic(NULL,studio,'self-produce',song,4,'','standard','demo',0,start_at,start_at+interval '4 hours','starter',booking_key);
  IF replay->>'bookingId' IS DISTINCT FROM book_id::text OR replay->>'idempotent' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'booking_replay_incorrect'; END IF;
  BEGIN
    PERFORM public.confirm_recording_session_atomic(NULL,studio,'self-produce',song,4,'','standard','demo',0,start_at+interval '4 hours',start_at+interval '8 hours','starter',booking_key||'-other');
    RAISE EXCEPTION 'unexpected_second_booking_success';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'starter_pass_already_used' THEN RAISE; END IF;
  END;
  receipt:=public.cancel_recording_session_atomic(book_id,'rollback smoke test',booking_key||'-cancel');
  IF receipt#>>'{refund,amountMinor}' IS DISTINCT FROM '0' OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p AND cash=cash_before) OR NOT EXISTS(SELECT 1 FROM private.first_song_starter_receipts WHERE user_id=u AND pass_used_at IS NOT NULL AND recording_booking_id=book_id) THEN RAISE EXCEPTION 'cancellation_incorrect %',receipt; END IF;
  RAISE NOTICE 'Starter smoke test passed';
END
$test$;
ROLLBACK;
SELECT 'starter journey assertions passed; fixture rolled back' AS verification;
