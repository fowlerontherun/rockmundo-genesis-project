-- Operator/staging regression: one rollback-only subtransaction.
-- Uses existing valid foreign-key references, never commits test rows/rewards.
-- Run only with database operator privileges, not through the client API.
DO $test$
DECLARE
  src public.recording_sessions;
  pay public.booking_payments;
  sid uuid := gen_random_uuid();
  claim uuid;
  k text := 'rollback-recording-'||sid::text;
  grant_result jsonb;
  wallet_before bigint;
  wallet_after bigint;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.role','service_role',true);
    SELECT r.* INTO src FROM public.recording_sessions r
    JOIN public.profiles p ON p.id=r.profile_id AND p.user_id=r.user_id
    JOIN public.booking_payments bp ON bp.booking_type='recording' AND bp.booking_id=r.id
    WHERE r.status='completed' AND p.deleted_at IS NULL AND p.died_at IS NULL
      AND bp.amount_minor>0 AND bp.refunded_amount_minor=0
      AND bp.profile_id=r.payment_profile_id AND bp.band_id IS NOT DISTINCT FROM r.band_id
      AND bp.idempotency_key=r.funding_idempotency_key AND bp.payment_source=r.payment_source
      AND bp.amount_minor=r.total_cost::bigint*100
    ORDER BY (r.band_id IS NULL) DESC,r.id LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'No eligible recording fixture reference'; END IF;
    SELECT * INTO STRICT pay FROM public.booking_payments
      WHERE booking_type='recording' AND booking_id=src.id;
    SELECT coalesce((SELECT xp_balance FROM public.player_xp_wallet WHERE profile_id=src.profile_id),0)
      INTO wallet_before;
    INSERT INTO public.recording_sessions(id,user_id,profile_id,band_id,studio_id,song_id,
      duration_hours,total_cost,status,scheduled_start,scheduled_end,recording_type,recording_version,
      quality_improvement,payment_source,payment_profile_id,funding_idempotency_key,xp_awards)
    VALUES(sid,src.user_id,src.profile_id,src.band_id,src.studio_id,src.song_id,
      4,src.total_cost,'scheduled',now()-interval '5 hours',now()-interval '1 hour',
      'demo','standard',0,src.payment_source,src.payment_profile_id,k,
      jsonb_build_array(jsonb_build_object('profileId',src.profile_id,'skill','performance','amount',20)));
    INSERT INTO public.booking_payments(booking_type,booking_id,band_id,profile_id,payment_source,
      amount_minor,currency_code,idempotency_key,payer_balance_after_minor)
    VALUES('recording',sid,pay.band_id,pay.profile_id,pay.payment_source,pay.amount_minor,
      pay.currency_code,k,pay.payer_balance_after_minor);
    claim:=public.claim_recording_completion(sid);
    IF claim IS NULL OR public.claim_recording_completion(sid) IS NOT NULL THEN
      RAISE EXCEPTION 'Recording claim exclusion failed';
    END IF;
    IF public.finalize_recording_completion(sid,gen_random_uuid()) IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Wrong claim accepted';
    END IF;
    grant_result:=public.award_recording_xp_atomic(sid);
    IF grant_result->>'awarded_xp' IS DISTINCT FROM '20' OR grant_result->>'new_grants' IS DISTINCT FROM '1' THEN
      RAISE EXCEPTION 'First XP award failed: %',grant_result;
    END IF;
    grant_result:=public.award_recording_xp_atomic(sid);
    IF grant_result->>'awarded_xp' IS DISTINCT FROM '0' OR grant_result->>'new_grants' IS DISTINCT FROM '0' THEN
      RAISE EXCEPTION 'Duplicate XP award accepted';
    END IF;
    SELECT xp_balance INTO wallet_after FROM public.player_xp_wallet WHERE profile_id=src.profile_id;
    IF wallet_after-wallet_before IS DISTINCT FROM 20::bigint THEN RAISE EXCEPTION 'Wallet delta mismatch'; END IF;
    IF public.finalize_recording_completion(sid,claim) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Valid recording finalization failed';
    END IF;
    IF public.finalize_recording_completion(sid,claim) IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Duplicate finalization accepted';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM private.recording_completion_receipts q
      JOIN public.recording_sessions r ON r.id=q.session_id
      WHERE q.session_id=sid AND q.claim_id=claim AND q.funding_evidence='paid'
      AND q.xp_grant_count=1 AND r.status='completed' AND r.completion_claim_id IS NULL) THEN
      RAISE EXCEPTION 'Recording receipt or status mismatch';
    END IF;
    RAISE EXCEPTION 'rollback successful recording assertions' USING ERRCODE='PZ001';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN
    NULL; -- rolls back every mutation inside the subtransaction
  END;
  IF EXISTS(SELECT 1 FROM public.recording_sessions WHERE id=sid)
    OR EXISTS(SELECT 1 FROM private.recording_completion_receipts WHERE session_id=sid)
    OR EXISTS(SELECT 1 FROM public.booking_payments WHERE idempotency_key=k)
    OR EXISTS(SELECT 1 FROM public.recording_xp_grants WHERE session_id=sid)
    OR EXISTS(SELECT 1 FROM public.experience_ledger WHERE metadata->>'session_id'=sid::text)
  THEN RAISE EXCEPTION 'Recording fixture escaped rollback'; END IF;
  IF coalesce((SELECT xp_balance FROM public.player_xp_wallet WHERE profile_id=src.profile_id),0)
    IS DISTINCT FROM wallet_before THEN RAISE EXCEPTION 'Wallet rollback mismatch'; END IF;
END $test$;
