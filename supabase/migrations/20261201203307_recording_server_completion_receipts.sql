-- Forward-only: record successful service-owned finalization, without
-- retroactively certifying historical recordings or changing XP/payment logic.
CREATE TABLE IF NOT EXISTS private.recording_completion_receipts (
  session_id uuid PRIMARY KEY REFERENCES public.recording_sessions(id) ON DELETE CASCADE,
  claim_id uuid NOT NULL,
  user_id uuid,
  profile_id uuid,
  song_id uuid,
  band_id uuid,
  scheduled_end timestamptz NOT NULL,
  completed_at timestamptz NOT NULL,
  funding_evidence text NOT NULL CHECK (funding_evidence IN ('paid','starter_pass','unverified')),
  xp_grant_count integer NOT NULL CHECK (xp_grant_count >= 0),
  CHECK (completed_at >= scheduled_end)
);
ALTER TABLE private.recording_completion_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.recording_completion_receipts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.finalize_recording_completion(p_session_id uuid, p_claim_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_booking public.recording_sessions;
  v_boost integer;
  v_morale integer;
  v_funding text := 'unverified';
  v_grants integer;
BEGIN
  IF coalesce(nullif(current_setting('request.jwt.claim.role',true),''), auth.jwt()->>'role', nullif(current_setting('role',true),'none')) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE='42501';
  END IF;
  IF p_session_id IS NULL OR p_claim_id IS NULL THEN RETURN false; END IF;
  SELECT * INTO v_booking FROM public.recording_sessions
    WHERE id=p_session_id FOR UPDATE;
  IF NOT FOUND OR v_booking.status IS DISTINCT FROM 'in_progress'
     OR v_booking.completion_claim_id IS DISTINCT FROM p_claim_id
     OR v_booking.completion_claim_expires_at IS NULL
     OR v_booking.completion_claim_expires_at <= now()
     OR v_booking.scheduled_end IS NULL OR v_booking.scheduled_end > now()
     OR EXISTS (SELECT 1 FROM private.recording_completion_receipts r WHERE r.session_id=p_session_id) THEN
    RETURN false;
  END IF;

  -- A client-writable session flag or ordinary XP ledger row is not evidence.
  -- Zero-cost starter bookings remain supported through the protected receipt.
  IF EXISTS (
    SELECT 1 FROM private.first_song_starter_receipts r
    WHERE r.recording_booking_id=v_booking.id AND r.user_id=v_booking.user_id
      AND r.profile_id=v_booking.profile_id AND r.rehearsed_song_id=v_booking.song_id
      AND r.pass_used_at IS NOT NULL AND r.drink_used_at IS NOT NULL
      AND r.writing_completed_at IS NOT NULL
      AND v_booking.band_id IS NULL AND v_booking.total_cost=0
  ) THEN
    v_funding := 'starter_pass';
  ELSIF EXISTS (
    SELECT 1 FROM public.booking_payments b
    WHERE b.booking_type='recording' AND b.booking_id=v_booking.id
      AND b.profile_id=v_booking.payment_profile_id
      AND b.band_id IS NOT DISTINCT FROM v_booking.band_id
      AND b.idempotency_key=v_booking.funding_idempotency_key
      AND b.payment_source=v_booking.payment_source
      AND b.amount_minor>0 AND b.amount_minor=v_booking.total_cost::bigint*100
      AND coalesce(b.refunded_amount_minor,0)=0 AND b.refunded_at IS NULL
  ) THEN
    v_funding := 'paid';
  END IF;
  SELECT count(*)::integer INTO v_grants FROM public.recording_xp_grants x
    WHERE x.session_id=p_session_id AND x.xp_amount>0;

  IF v_booking.band_id IS NOT NULL AND coalesce(v_booking.quality_improvement,0)>0 THEN
    v_boost:=CASE WHEN v_booking.quality_improvement>=25 THEN 5
                  WHEN v_booking.quality_improvement>=15 THEN 3 ELSE 1 END;
    UPDATE public.bands SET morale=least(100,coalesce(morale,50)+v_boost)
      WHERE id=v_booking.band_id RETURNING morale INTO v_morale;
    IF FOUND THEN
      INSERT INTO public.band_health_events(
        band_id,event_type,delta,new_value,source,description)
      VALUES(v_booking.band_id,'morale',v_boost,v_morale,'recording_session',
        'Recording session: quality +'||v_booking.quality_improvement);
    END IF;
  END IF;
  UPDATE public.recording_sessions SET status='completed',
    completed_at=now(),completion_claim_id=NULL,completion_claim_expires_at=NULL
    WHERE id=p_session_id;

  -- The receipt and status/morale updates are one transaction.
  INSERT INTO private.recording_completion_receipts (
    session_id,claim_id,user_id,profile_id,song_id,band_id,scheduled_end,
    completed_at,funding_evidence,xp_grant_count
  ) VALUES (
    p_session_id,p_claim_id,v_booking.user_id,v_booking.profile_id,
    v_booking.song_id,v_booking.band_id,v_booking.scheduled_end,
    now(),v_funding,v_grants
  );
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.finalize_recording_completion(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_recording_completion(uuid,uuid) TO service_role;
