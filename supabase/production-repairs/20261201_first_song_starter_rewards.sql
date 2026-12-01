-- #4858: requires 20261201_first_song_starter_session.sql.
-- Account-bound virtual consumables. Never grant cash or transferable stock.
BEGIN;
ALTER TABLE private.first_song_starter_receipts
  ADD COLUMN IF NOT EXISTS rehearsed_song_id uuid,
  ADD COLUMN IF NOT EXISTS drink_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS recording_booking_id uuid,
  ADD COLUMN IF NOT EXISTS pass_used_at timestamptz;

CREATE OR REPLACE FUNCTION public.get_first_song_starter_rewards(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_receipt private.first_song_starter_receipts%ROWTYPE;
  v_song public.songs%ROWTYPE;
BEGIN
  IF v_user IS NULL OR p_profile_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=p_profile_id AND p.user_id=v_user
      AND p.deleted_at IS NULL AND p.died_at IS NULL
  ) THEN RAISE EXCEPTION 'starter_profile_not_owned' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_receipt FROM private.first_song_starter_receipts r
    WHERE r.user_id=v_user AND r.profile_id=p_profile_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('eligible',false); END IF;
  SELECT s.* INTO v_song FROM public.songwriting_projects p
    JOIN public.songs s ON s.id=p.song_id AND s.songwriting_project_id=p.id
    WHERE p.id=v_receipt.project_id AND p.profile_id=p_profile_id
      AND p.user_id=v_user AND p.status='converted'
      AND s.user_id=v_user AND s.profile_id=p_profile_id
      AND s.band_id IS NULL AND NOT COALESCE(s.archived,false)
      AND s.status IN ('draft','completed','written','recorded','released');
  RETURN jsonb_build_object(
    'eligible',true,'writingComplete',v_receipt.writing_completed_at IS NOT NULL,
    'songId',v_song.id,'songTitle',v_song.title,
    'drinkAvailable',v_receipt.writing_completed_at IS NOT NULL AND v_song.id IS NOT NULL
       AND v_receipt.drink_used_at IS NULL AND v_song.status IN ('draft','completed','written')
       AND NOT EXISTS (SELECT 1 FROM public.recording_sessions rs
                       WHERE rs.song_id=v_song.id AND rs.status <> 'cancelled'),
    'rehearsalPercent',CASE WHEN v_receipt.rehearsed_song_id=v_song.id
                             AND v_receipt.drink_used_at IS NOT NULL THEN 100 ELSE 0 END,
    'passAvailable',v_receipt.writing_completed_at IS NOT NULL AND v_song.id IS NOT NULL
       AND v_receipt.rehearsed_song_id=v_song.id AND v_receipt.drink_used_at IS NOT NULL
       AND v_receipt.pass_used_at IS NULL AND v_song.status IN ('draft','completed','written')
       AND NOT EXISTS (SELECT 1 FROM public.recording_sessions rs
                       WHERE rs.song_id=v_song.id AND rs.status <> 'cancelled'),
    'passUsed',v_receipt.pass_used_at IS NOT NULL,
    'bookingId',v_receipt.recording_booking_id
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_first_song_starter_rewards(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_first_song_starter_rewards(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.redeem_first_song_rehearsal_drink(p_profile_id uuid,p_song_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_receipt private.first_song_starter_receipts%ROWTYPE;
BEGIN
  IF v_user IS NULL OR p_song_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=p_profile_id AND p.user_id=v_user
      AND p.deleted_at IS NULL AND p.died_at IS NULL
  ) THEN RAISE EXCEPTION 'starter_profile_not_owned' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_receipt FROM private.first_song_starter_receipts r
    WHERE r.user_id=v_user AND r.profile_id=p_profile_id FOR UPDATE;
  IF NOT FOUND OR v_receipt.writing_completed_at IS NULL THEN
    RAISE EXCEPTION 'starter_drink_unavailable';
  END IF;
  IF v_receipt.drink_used_at IS NOT NULL THEN
    IF v_receipt.rehearsed_song_id=p_song_id THEN
      RETURN public.get_first_song_starter_rewards(p_profile_id);
    END IF;
    RAISE EXCEPTION 'starter_drink_already_used';
  END IF;
  PERFORM 1 FROM public.songwriting_projects p JOIN public.songs s ON s.id=p.song_id
    WHERE p.id=v_receipt.project_id AND p.user_id=v_user AND p.profile_id=p_profile_id
      AND p.status='converted' AND s.id=p_song_id AND s.songwriting_project_id=p.id
      AND s.user_id=v_user AND s.profile_id=p_profile_id AND s.band_id IS NULL
      AND NOT COALESCE(s.archived,false) AND s.status IN ('draft','completed','written')
    FOR UPDATE OF s;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.recording_sessions rs
                          WHERE rs.song_id=p_song_id AND rs.status <> 'cancelled') THEN
    RAISE EXCEPTION 'starter_song_not_eligible';
  END IF;
  UPDATE private.first_song_starter_receipts
    SET rehearsed_song_id=p_song_id, drink_used_at=now()
    WHERE user_id=v_user;
  RETURN public.get_first_song_starter_rewards(p_profile_id);
END;
$$;
REVOKE ALL ON FUNCTION public.redeem_first_song_rehearsal_drink(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_first_song_rehearsal_drink(uuid,uuid) TO authenticated;

-- The solo booking RPC uses the receipt as the authoritative rehearsal state.
-- Patch the installed payment implementation (or the inner implementation in
-- a fully migrated environment), never replace it with an alternative booking.
DO $patch$
DECLARE
  v_def text;
  v_old text;
  v_new text;
  v_target regprocedure;
  v_anchors text[] := ARRAY[]::text[];
  v_replacements text[] := ARRAY[]::text[];
  i integer;
BEGIN
  v_target := COALESCE(
    to_regprocedure('public._confirm_recording_session_atomic_unchecked(uuid,uuid,text,uuid,integer,text,text,text,integer,timestamptz,timestamptz,text,text)'),
    'public.confirm_recording_session_atomic(uuid,uuid,text,uuid,integer,text,text,text,integer,timestamptz,timestamptz,text,text)'::regprocedure);
  v_def := pg_get_functiondef(v_target);
  IF strpos(v_def,'v_starter_requested') > 0 THEN RETURN; END IF;

  v_anchors := array_append(v_anchors,$anchor$  v_payment jsonb;
BEGIN$anchor$);
  v_replacements := array_append(v_replacements,$replacement$  v_payment jsonb;
  v_starter_requested boolean := p_payment_source IS NOT DISTINCT FROM 'starter';
  v_starter private.first_song_starter_receipts%ROWTYPE;
BEGIN$replacement$);

  v_anchors := array_append(v_anchors,$anchor$  SELECT *
    INTO v_existing
    FROM public.recording_sessions s
   WHERE s.funding_idempotency_key = p_idempotency_key;$anchor$);
  v_replacements := array_append(v_replacements,$replacement$  IF v_starter_requested THEN
    IF p_band_id IS NOT NULL OR p_duration_hours IS DISTINCT FROM 4
      OR p_recording_type IS DISTINCT FROM 'demo'
      OR COALESCE(NULLIF(p_recording_version,''),'standard') <> 'standard'
      OR COALESCE(NULLIF(p_producer_id,''),'self-produce') <> 'self-produce'
      OR COALESCE(p_orchestra_size,'') <> '' THEN
      RAISE EXCEPTION 'starter_pass_requires_solo_standard_demo';
    END IF;
    -- Serializes retries and distinct booking attempts using the same pass.
    SELECT * INTO v_starter FROM private.first_song_starter_receipts r
      WHERE r.user_id=auth.uid() AND r.profile_id=v_profile_id
        AND r.rehearsed_song_id=p_song_id AND r.writing_completed_at IS NOT NULL
        AND r.drink_used_at IS NOT NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'starter_pass_unavailable'; END IF;
    p_payment_source := 'personal';
  END IF;

  SELECT *
    INTO v_existing
    FROM public.recording_sessions s
   WHERE s.funding_idempotency_key = p_idempotency_key;
  IF v_starter_requested AND v_existing.id IS NOT NULL
      AND (v_existing.user_id IS DISTINCT FROM auth.uid()
           OR v_existing.profile_id IS DISTINCT FROM v_profile_id
           OR v_existing.id IS DISTINCT FROM v_starter.recording_booking_id) THEN
    RAISE EXCEPTION 'starter_booking_idempotency_mismatch';
  END IF;$replacement$);

  v_anchors := array_append(v_anchors,$anchor$  IF p_duration_hours NOT IN (4, 8) THEN$anchor$);
  v_replacements := array_append(v_replacements,$replacement$  IF v_starter_requested THEN
    IF v_starter.pass_used_at IS NOT NULL THEN RAISE EXCEPTION 'starter_pass_already_used'; END IF;
    PERFORM 1 FROM public.profiles p WHERE p.id=v_profile_id AND p.user_id=auth.uid()
      AND p.deleted_at IS NULL AND p.died_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'starter_profile_not_owned'; END IF;
    PERFORM 1 FROM public.songwriting_projects p JOIN public.songs s ON s.id=p.song_id
      WHERE p.id=v_starter.project_id AND p.user_id=auth.uid() AND p.profile_id=v_profile_id
        AND p.status='converted' AND s.id=p_song_id AND s.songwriting_project_id=p.id
        AND s.user_id=auth.uid() AND s.profile_id=v_profile_id AND s.band_id IS NULL
        AND NOT COALESCE(s.archived,false) AND s.status IN ('draft','completed','written')
      FOR UPDATE OF s;
    IF NOT FOUND OR EXISTS (SELECT 1 FROM public.recording_sessions rs
                            WHERE rs.song_id=p_song_id AND rs.status <> 'cancelled') THEN
      RAISE EXCEPTION 'starter_song_not_eligible';
    END IF;
    IF EXISTS (SELECT 1 FROM public.player_scheduled_activities a
        WHERE a.profile_id=v_profile_id AND a.status IN ('scheduled','in_progress')
          AND a.scheduled_start < p_scheduled_end AND a.scheduled_end > p_scheduled_start)
      OR EXISTS (SELECT 1 FROM public.recording_sessions rs WHERE rs.profile_id=v_profile_id
        AND rs.status IN ('scheduled','in_progress')
        AND rs.scheduled_start < p_scheduled_end AND rs.scheduled_end > p_scheduled_start) THEN
      RAISE EXCEPTION 'starter_recording_schedule_conflict';
    END IF;
  END IF;

  IF p_band_id IS NULL AND EXISTS (
      SELECT 1 FROM private.first_song_starter_receipts r
      WHERE r.user_id=auth.uid() AND r.profile_id=v_profile_id
        AND r.rehearsed_song_id=p_song_id AND r.drink_used_at IS NOT NULL
  ) THEN p_rehearsal_bonus := 10; END IF;

  IF p_duration_hours NOT IN (4, 8) THEN$replacement$);

  v_anchors := array_append(v_anchors,$anchor$  v_total_cost := GREATEST(0, v_studio_cost + v_producer_cost + v_orchestra_cost);$anchor$);
  v_replacements := array_append(v_replacements,$replacement$  IF v_starter_requested THEN
    IF v_studio.company_id IS NOT NULL OR COALESCE(v_studio.is_company_owned,false)
      OR COALESCE(v_studio.minimum_booking_hours,4)>4
      OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=v_profile_id
                      AND p.current_city_id=v_studio.city_id) THEN
      RAISE EXCEPTION 'starter_pass_requires_local_public_studio';
    END IF;
    -- Public studio fee waiver, no phantom revenue or premium upgrade subsidy.
    v_studio_cost := 0;
  END IF;
  v_total_cost := GREATEST(0, v_studio_cost + v_producer_cost + v_orchestra_cost);$replacement$);

  v_anchors := array_append(v_anchors,$anchor$      'payment_source', p_payment_source,
      'label_studio_free', v_label_owned,$anchor$);
  v_replacements := array_append(v_replacements,$replacement$      'payment_source', p_payment_source,
      'starter_pass_used', v_starter_requested,
      'label_studio_free', v_label_owned,$replacement$);

  v_anchors := array_append(v_anchors,$anchor$  RETURNING id INTO v_recording_id;

  IF v_orchestra_musicians > 0 THEN$anchor$);
  v_replacements := array_append(v_replacements,$replacement$  RETURNING id INTO v_recording_id;

  IF v_starter_requested THEN
    UPDATE private.first_song_starter_receipts
      SET recording_booking_id=v_recording_id,pass_used_at=now()
      WHERE user_id=auth.uid() AND pass_used_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'starter_pass_already_used'; END IF;
  END IF;

  IF v_orchestra_musicians > 0 THEN$replacement$);

  FOR i IN 1..array_length(v_anchors,1) LOOP
    v_old := v_anchors[i]; v_new := v_replacements[i];
    IF strpos(v_def,v_old)=0 OR length(v_def)-length(replace(v_def,v_old,''))<>length(v_old) THEN
      RAISE EXCEPTION 'STARTER_RECORDING_AUTHORITY_DRIFT anchor %',i;
    END IF;
    v_def := replace(v_def,v_old,v_new);
  END LOOP;
  EXECUTE v_def;
END;
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
