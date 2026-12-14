CREATE OR REPLACE FUNCTION public.claim_gig_completion_attempt(p_gig_id uuid, p_idempotency_key text, p_max_attempts integer DEFAULT 6)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  g public.gigs%ROWTYPE;
  existing public.gig_completion_attempts%ROWTYPE;
  v_attempt public.gig_completion_attempts%ROWTYPE;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'idempotency_key_required';
  END IF;

  SELECT * INTO existing FROM public.gig_completion_attempts WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'claimed', false,
      'reason', 'duplicate_idempotency_key',
      'attemptId', existing.id,
      'attemptNumber', existing.attempt_number,
      'status', existing.status
    );
  END IF;

  SELECT * INTO g FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;

  IF g.status = 'completed' AND g.result_ready_at IS NOT NULL THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'already_completed');
  END IF;

  IF g.status IN ('cancelled') THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'terminal_status');
  END IF;

  IF g.status NOT IN ('in_progress','ready_for_completion','processing_outcome') THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'not_ready');
  END IF;
  IF g.completion_claimed_at > now() - interval '5 minutes' THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'active_completion_claim');
  END IF;
  IF g.completion_needs_attention THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'needs_attention');
  END IF;

  IF g.completion_next_retry_at IS NOT NULL AND g.completion_next_retry_at > now() THEN
    RETURN jsonb_build_object(
      'claimed', false,
      'reason', 'cooldown',
      'retryAt', g.completion_next_retry_at
    );
  END IF;

  IF g.completion_attempt_count >= p_max_attempts THEN
    UPDATE public.gigs
       SET completion_needs_attention = true, updated_at = now()
     WHERE id = p_gig_id;
    RETURN jsonb_build_object('claimed', false, 'reason', 'attempts_exhausted');
  END IF;

  INSERT INTO public.gig_completion_attempts (gig_id, idempotency_key, attempt_number, status)
  VALUES (p_gig_id, p_idempotency_key, g.completion_attempt_count + 1, 'processing')
  RETURNING * INTO v_attempt;

  UPDATE public.gigs
     SET completion_attempt_count = g.completion_attempt_count + 1,
         completion_last_attempt_at = now(),
         completion_next_retry_at = now() + interval '10 minutes',
         updated_at = now()
   WHERE id = p_gig_id;

  RETURN jsonb_build_object(
    'claimed', true,
    'attemptId', v_attempt.id,
    'attemptNumber', v_attempt.attempt_number
  );
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('claimed', false, 'reason', 'duplicate_idempotency_key');
END; $function$;
CREATE OR REPLACE FUNCTION public.record_gig_completion_attempt(p_attempt_id uuid, p_success boolean, p_error text DEFAULT NULL::text, p_max_attempts integer DEFAULT 6)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  a public.gig_completion_attempts%ROWTYPE;
  g public.gigs%ROWTYPE;
  v_delay interval;
  v_exhausted boolean := false;
BEGIN
  SELECT * INTO a FROM public.gig_completion_attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'attempt_not_found'; END IF;

  IF a.status <> 'processing' THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'already_recorded', 'status', a.status);
  END IF;

  UPDATE public.gig_completion_attempts
     SET status = CASE WHEN p_success THEN 'succeeded' ELSE 'failed' END,
         error_message = CASE WHEN p_success THEN NULL ELSE left(coalesce(p_error, 'unknown_error'), 2000) END,
         finished_at = now()
   WHERE id = p_attempt_id;

  SELECT * INTO g FROM public.gigs WHERE id=a.gig_id FOR UPDATE;
  IF NOT FOUND OR g.completion_attempt_count IS DISTINCT FROM a.attempt_number OR g.status='cancelled' OR (g.status='completed' AND g.result_ready_at IS NOT NULL) THEN
    RETURN jsonb_build_object('recorded',true,'success',p_success,'stateUpdated',false,'reason','stale_or_terminal');
  END IF;
  IF p_success THEN
    UPDATE public.gigs
       SET completion_next_retry_at = NULL,
           completion_last_error = NULL,
           completion_needs_attention = false,
           updated_at = now()
     WHERE id = a.gig_id;
    RETURN jsonb_build_object('recorded', true, 'success', true);
  END IF;

  v_delay := CASE a.attempt_number
    WHEN 1 THEN interval '2 minutes'
    WHEN 2 THEN interval '5 minutes'
    WHEN 3 THEN interval '15 minutes'
    WHEN 4 THEN interval '45 minutes'
    ELSE interval '2 hours'
  END;

  v_exhausted := a.attempt_number >= p_max_attempts;

  UPDATE public.gigs
     SET completion_last_error = left(coalesce(p_error, 'unknown_error'), 2000),
         completion_next_retry_at = CASE WHEN v_exhausted THEN NULL ELSE now() + v_delay END,
         completion_needs_attention = v_exhausted,
         updated_at = now()
   WHERE id = a.gig_id;

  RETURN jsonb_build_object(
    'recorded', true,
    'success', false,
    'exhausted', v_exhausted,
    'retryAt', CASE WHEN v_exhausted THEN NULL ELSE now() + v_delay END
  );
END; $function$;
revoke all on function public.claim_gig_completion_attempt(uuid,text,integer),public.record_gig_completion_attempt(uuid,boolean,text,integer) from public,anon,authenticated;
grant execute on function public.claim_gig_completion_attempt(uuid,text,integer),public.record_gig_completion_attempt(uuid,boolean,text,integer) to service_role;
