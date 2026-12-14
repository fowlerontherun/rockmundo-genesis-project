-- Operator/staging regression, always rolled back. No real rewards persist.
DO $test$
DECLARE
  src public.band_rehearsals;
  pay public.booking_payments;
  rid uuid := gen_random_uuid();
  k text := 'rollback-rehearsal-'||rid::text;
  v_result jsonb;
  before_minutes integer;
  after_minutes integer;
  before_chem integer;
  before_morale numeric;
  expected_chem integer;
  rewards integer;
  xp_before jsonb;
  xp_after jsonb;
  v_skill_before jsonb;
  v_skill_after jsonb;
  v_skill_checked integer:=0;
  v_skill_deltas record;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.role','service_role',true);
    SELECT r.* INTO src FROM public.band_rehearsals r
    JOIN public.bands b ON b.id=r.band_id
    JOIN public.booking_payments p ON p.booking_type='rehearsal' AND p.booking_id=r.id
    WHERE r.status='completed' AND r.selected_song_id IS NOT NULL
      AND p.band_id=r.band_id AND p.profile_id=r.payment_profile_id
      AND p.amount_minor=r.total_cost::bigint*100 AND p.amount_minor>0
      AND p.refunded_amount_minor=0 AND p.refunded_at IS NULL
      AND p.payment_source=r.payment_source AND p.idempotency_key=r.funding_idempotency_key
      AND EXISTS (SELECT 1 FROM public.band_members m JOIN public.profiles pr ON pr.id=m.profile_id
        WHERE m.band_id=r.band_id AND m.member_status='active'
          AND pr.deleted_at IS NULL AND pr.died_at IS NULL)
    AND EXISTS (SELECT 1 FROM public.band_members bm JOIN public.profiles pr ON pr.id=bm.profile_id
      JOIN public.skill_progress sp ON sp.profile_id=pr.id AND sp.skill_slug=CASE
        WHEN lower(bm.instrument_role) LIKE '%bass%' THEN 'bass'
        WHEN lower(bm.instrument_role) LIKE '%guitar%' THEN 'guitar'
        WHEN lower(bm.instrument_role) LIKE '%drum%' THEN 'drums'
        WHEN lower(bm.instrument_role) LIKE '%vocal%' OR lower(bm.instrument_role) LIKE '%sing%' THEN 'vocals'
        ELSE 'performance' END
      WHERE bm.band_id=r.band_id AND bm.member_status='active'
        AND pr.deleted_at IS NULL AND pr.died_at IS NULL
        AND lower(bm.instrument_role) ~ '(bass|guitar|drum|vocal|sing)'
        AND sp.current_level>=1 AND sp.current_level<public.progression_skill_max_level(sp.skill_slug)
        AND public.skill_tier_unlocked(pr.id,sp.skill_slug)
        AND sp.required_xp-sp.current_xp>90)
    ORDER BY r.id LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'No eligible rehearsal fixture reference'; END IF;
    SELECT * INTO STRICT pay FROM public.booking_payments WHERE booking_type='rehearsal' AND booking_id=src.id;
    SELECT coalesce(chemistry_level,0),coalesce(morale,50) INTO before_chem,before_morale
      FROM public.bands WHERE id=src.band_id;
    SELECT coalesce((SELECT familiarity_minutes FROM public.band_song_familiarity
      WHERE band_id=src.band_id AND song_id=src.selected_song_id),0) INTO before_minutes;
    SELECT coalesce(jsonb_object_agg(p.id::text,coalesce(p.experience,0)),'{}'::jsonb) INTO xp_before
      FROM public.profiles p WHERE EXISTS (SELECT 1 FROM public.band_members m
        WHERE m.band_id=src.band_id AND (m.profile_id=p.id OR (m.profile_id IS NULL AND m.user_id=p.user_id)));
    SELECT coalesce(jsonb_object_agg(sp.id::text,to_jsonb(sp)),'{}'::jsonb)
      INTO v_skill_before FROM public.skill_progress sp
      WHERE EXISTS (SELECT 1 FROM public.band_members m WHERE m.band_id=src.band_id AND m.profile_id=sp.profile_id);
    INSERT INTO public.band_rehearsals(id,band_id,rehearsal_room_id,duration_hours,
      scheduled_start,scheduled_end,created_at,status,total_cost,selected_song_id,
      payment_source,payment_profile_id,funding_idempotency_key)
    VALUES(rid,src.band_id,src.rehearsal_room_id,2,now()-interval '3 hours',
      now()-interval '1 hour',now()-interval '4 hours','in_progress',src.total_cost,
      src.selected_song_id,src.payment_source,src.payment_profile_id,k);
    INSERT INTO public.booking_payments(booking_type,booking_id,band_id,profile_id,payment_source,
      amount_minor,currency_code,idempotency_key,payer_balance_after_minor)
    VALUES('rehearsal',rid,pay.band_id,pay.profile_id,pay.payment_source,pay.amount_minor,
      pay.currency_code,k,pay.payer_balance_after_minor);
    IF NOT public.is_verified_rehearsal_learning_completion(rid) THEN RAISE EXCEPTION 'Payment evidence rejected'; END IF;
    -- Seeded invitations are not finalised attendance; no recovery penalty is expected.
    IF EXISTS(SELECT 1 FROM public.band_rehearsal_participants WHERE rehearsal_id=rid
      AND (participation_status='confirmed' OR attended_at IS NOT NULL)) THEN
      RAISE EXCEPTION 'Unexpected attendance fixture';
    END IF;
    v_result:=public.finalize_rehearsal_completion(rid);
    IF v_result IS NULL THEN RAISE EXCEPTION 'Valid rehearsal finalization failed'; END IF;
    SELECT familiarity_minutes INTO after_minutes FROM public.band_song_familiarity
      WHERE band_id=src.band_id AND song_id=src.selected_song_id;
    IF after_minutes-before_minutes IS DISTINCT FROM 120 THEN
      RAISE EXCEPTION 'Familiarity delta mismatch: expected 120, got %',after_minutes-before_minutes;
    END IF;
    IF (v_result->'songResults'->0->>'addedMinutes')::int IS DISTINCT FROM 120 THEN
      RAISE EXCEPTION 'Actual familiarity report mismatch';
    END IF;
    expected_chem:=greatest(0,least(100,before_chem+floor(5*round(0.7+greatest(0,least(100,before_morale))*0.006,2))::int)-before_chem);
    IF (SELECT chemistry_level FROM public.bands WHERE id=src.band_id) IS DISTINCT FROM before_chem+expected_chem
      OR (SELECT morale FROM public.bands WHERE id=src.band_id) IS DISTINCT FROM least(100,before_morale+3)
      OR (v_result->>'chemistryGain')::int IS DISTINCT FROM expected_chem THEN
      RAISE EXCEPTION 'Chemistry or morale settlement mismatch';
    END IF;
    SELECT count(*) INTO rewards FROM public.band_rehearsal_learning_rewards WHERE rehearsal_id=rid AND xp_awarded=30;
    IF rewards<1 OR (v_result->>'xpRecipientCount')::int IS DISTINCT FROM rewards
      OR (v_result->>'xpEarned')::int IS DISTINCT FROM 30 THEN
      RAISE EXCEPTION 'Learning XP evidence mismatch: %',v_result;
    END IF;
    IF EXISTS(SELECT 1 FROM public.band_rehearsal_learning_rewards rw JOIN public.profiles p ON p.id=rw.profile_id
      WHERE rw.rehearsal_id=rid AND (coalesce(p.experience,0)-(xp_before->>p.id::text)::int) IS DISTINCT FROM rw.xp_awarded)
      THEN RAISE EXCEPTION 'Character XP delta mismatch'; END IF;
    FOR v_skill_deltas IN
      SELECT sp.id,sp.current_xp,sp.current_level,sp.skill_slug,rw.skill_xp_awarded,
        v_skill_before->sp.id::text AS prior
      FROM public.band_rehearsal_learning_rewards rw
      JOIN public.skill_progress sp ON sp.profile_id=rw.profile_id AND sp.skill_slug=rw.skill_slug
      WHERE rw.rehearsal_id=rid AND rw.skill_xp_awarded>0
        AND rw.skill_slug IN ('bass','guitar','drums','vocals')
        AND ((v_skill_before->sp.id::text->>'required_xp')::int -
             (v_skill_before->sp.id::text->>'current_xp')::int)>90
    LOOP
      IF v_skill_deltas.current_level IS DISTINCT FROM (v_skill_deltas.prior->>'current_level')::int
         OR v_skill_deltas.current_xp-(v_skill_deltas.prior->>'current_xp')::int IS DISTINCT FROM v_skill_deltas.skill_xp_awarded
      THEN RAISE EXCEPTION 'Instrument XP delta mismatch'; END IF;
      v_skill_checked:=v_skill_checked+1;
    END LOOP;
    IF v_skill_checked=0 THEN RAISE EXCEPTION 'No eligible instrument XP tested'; END IF;
    SELECT coalesce(jsonb_object_agg(sp.id::text,to_jsonb(sp)),'{}'::jsonb)
      INTO v_skill_after FROM public.skill_progress sp
      WHERE EXISTS (SELECT 1 FROM public.band_members m WHERE m.band_id=src.band_id AND m.profile_id=sp.profile_id);
    IF public.finalize_rehearsal_completion(rid) IS NOT NULL THEN RAISE EXCEPTION 'Duplicate settlement accepted'; END IF;
    IF (SELECT familiarity_minutes FROM public.band_song_familiarity WHERE band_id=src.band_id AND song_id=src.selected_song_id) IS DISTINCT FROM after_minutes
      OR (SELECT count(*) FROM public.band_rehearsal_learning_rewards WHERE rehearsal_id=rid) IS DISTINCT FROM rewards::bigint THEN
      RAISE EXCEPTION 'Duplicate settlement altered rewards';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM private.rehearsal_completion_receipts q JOIN public.band_rehearsals r ON r.id=q.rehearsal_id
      WHERE q.rehearsal_id=rid AND q.funding_verified AND q.result=v_result AND r.status='completed') THEN
      RAISE EXCEPTION 'Rehearsal receipt or status mismatch';
    END IF;
    IF v_skill_after IS DISTINCT FROM (
      SELECT coalesce(jsonb_object_agg(sp.id::text,to_jsonb(sp)),'{}'::jsonb)
      FROM public.skill_progress sp
      WHERE EXISTS (SELECT 1 FROM public.band_members m WHERE m.band_id=src.band_id AND m.profile_id=sp.profile_id)
    ) THEN RAISE EXCEPTION 'Duplicate settlement altered skill progression'; END IF;
    -- A completed booking and an invitation are not evidence of attendance.
    IF NOT EXISTS (SELECT 1 FROM public.band_rehearsal_participants WHERE rehearsal_id=rid AND participation_status='invited')
      THEN RAISE EXCEPTION 'No invitation rows to test'; END IF;
    IF public.capture_contributions_for_rehearsal(rid) <> 0
      OR EXISTS (SELECT 1 FROM public.band_contribution_events WHERE source_entity_type='band_rehearsal' AND source_entity_id=rid)
      THEN RAISE EXCEPTION 'Invitation counted as attendance'; END IF;
    UPDATE public.band_rehearsal_participants SET participation_status='confirmed',responded_at=now()
      WHERE rehearsal_id=rid AND participation_status='invited';
    IF public.capture_contributions_for_rehearsal(rid) <> 0
      OR EXISTS (SELECT 1 FROM public.band_contribution_events WHERE source_entity_type='band_rehearsal' AND source_entity_id=rid)
      THEN RAISE EXCEPTION 'Confirmation counted as attendance'; END IF;
    RAISE EXCEPTION 'rollback successful rehearsal assertions' USING ERRCODE='PZ001';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;
  IF EXISTS(SELECT 1 FROM public.band_rehearsals WHERE id=rid)
    OR EXISTS(SELECT 1 FROM private.rehearsal_completion_receipts WHERE rehearsal_id=rid)
    OR EXISTS(SELECT 1 FROM public.booking_payments WHERE idempotency_key=k)
    OR EXISTS(SELECT 1 FROM public.band_rehearsal_learning_rewards WHERE rehearsal_id=rid)
    OR EXISTS(SELECT 1 FROM public.band_rehearsal_participants WHERE rehearsal_id=rid)
    OR EXISTS(SELECT 1 FROM public.experience_ledger WHERE metadata->>'rehearsal_id'=rid::text)
    OR EXISTS(SELECT 1 FROM public.band_contribution_events WHERE source_entity_type='band_rehearsal' AND source_entity_id=rid)
    OR EXISTS(SELECT 1 FROM public.notifications WHERE metadata->>'rehearsal_id'=rid::text)
    THEN RAISE EXCEPTION 'Rehearsal fixture escaped rollback'; END IF;
  SELECT coalesce(jsonb_object_agg(p.id::text,coalesce(p.experience,0)),'{}'::jsonb) INTO xp_after
    FROM public.profiles p WHERE EXISTS (SELECT 1 FROM public.band_members m
      WHERE m.band_id=src.band_id AND (m.profile_id=p.id OR (m.profile_id IS NULL AND m.user_id=p.user_id)));
  IF v_skill_before IS DISTINCT FROM (
    SELECT coalesce(jsonb_object_agg(sp.id::text,to_jsonb(sp)),'{}'::jsonb)
      FROM public.skill_progress sp
      WHERE EXISTS (SELECT 1 FROM public.band_members m WHERE m.band_id=src.band_id AND m.profile_id=sp.profile_id)
  ) THEN RAISE EXCEPTION 'Instrument XP rollback mismatch'; END IF;
  IF xp_after IS DISTINCT FROM xp_before
    OR (SELECT coalesce(chemistry_level,0) FROM public.bands WHERE id=src.band_id) IS DISTINCT FROM before_chem
    OR (SELECT coalesce(morale,50) FROM public.bands WHERE id=src.band_id) IS DISTINCT FROM before_morale
    OR coalesce((SELECT familiarity_minutes FROM public.band_song_familiarity WHERE band_id=src.band_id AND song_id=src.selected_song_id),0) IS DISTINCT FROM before_minutes
    THEN RAISE EXCEPTION 'Rehearsal player/band rollback mismatch'; END IF;
END $test$;
