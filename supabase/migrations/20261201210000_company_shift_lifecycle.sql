-- Preserve historical claims and cash. Enforce scheduled completion prospectively.
CREATE OR REPLACE FUNCTION public.claim_company_shift(p_shift_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile uuid := public.current_profile_id();
  v_shift public.company_shifts;
  v_level integer := 0;
  v_claim uuid;
BEGIN
  IF v_profile IS NULL THEN RAISE EXCEPTION 'No active character'; END IF;
  SELECT * INTO v_shift FROM public.company_shifts WHERE id = p_shift_id FOR UPDATE;
  IF v_shift.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF v_shift.status <> 'open' THEN RAISE EXCEPTION 'This shift is no longer open'; END IF;
  IF v_shift.starts_at IS NULL OR v_shift.expires_at IS NULL OR v_shift.duration_hours IS NULL
    OR v_shift.starts_at+v_shift.duration_hours*interval '1 hour'>v_shift.expires_at
    OR v_shift.wage_per_hour IS NULL OR v_shift.wage_per_hour<=0 THEN
    RAISE EXCEPTION 'Invalid shift schedule or wage';
  END IF;
  IF now()>=v_shift.starts_at THEN RAISE EXCEPTION 'This shift has already started'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.companies c WHERE c.id=v_shift.company_id AND c.status='active' AND c.is_bankrupt=false)
    THEN RAISE EXCEPTION 'This company is not operating'; END IF;
  IF v_shift.expires_at IS NOT NULL AND v_shift.expires_at < now() THEN RAISE EXCEPTION 'This shift has expired'; END IF;
  IF COALESCE(v_shift.slots_filled,0) >= COALESCE(v_shift.slots_total,1) THEN RAISE EXCEPTION 'This shift is fully staffed'; END IF;
  IF v_shift.required_skill IS NOT NULL THEN
    SELECT COALESCE(MAX(current_level),0) INTO v_level FROM public.skill_progress
      WHERE profile_id = v_profile AND skill_slug = v_shift.required_skill;
    IF v_level < COALESCE(v_shift.min_skill_level,0) THEN
      RAISE EXCEPTION 'You need % level % to claim this shift', v_shift.required_skill, v_shift.min_skill_level;
    END IF;
  END IF;

  INSERT INTO public.company_shift_claims (shift_id, profile_id, status)
  VALUES (p_shift_id, v_profile, 'claimed')
  ON CONFLICT (shift_id, profile_id) DO NOTHING
  RETURNING id INTO v_claim;
  IF v_claim IS NULL THEN RAISE EXCEPTION 'You already claimed this shift'; END IF;

  UPDATE public.company_shifts
     SET slots_filled = COALESCE(slots_filled,0) + 1,
         status = CASE WHEN COALESCE(slots_filled,0) + 1 >= COALESCE(slots_total,1) THEN 'full' ELSE 'open' END,
         updated_at = now()
   WHERE id = p_shift_id;
  RETURN v_claim;
END;
$function$;
CREATE OR REPLACE FUNCTION public.complete_company_shift(p_claim_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile uuid := public.current_profile_id();
  v_claim public.company_shift_claims;
  v_shift public.company_shifts;
  v_pay numeric;
  v_balance numeric;
BEGIN
  IF v_profile IS NULL THEN RAISE EXCEPTION 'No active character'; END IF;
  SELECT * INTO v_claim FROM public.company_shift_claims WHERE id = p_claim_id FOR UPDATE;
  IF v_claim.id IS NULL OR v_claim.profile_id <> v_profile THEN RAISE EXCEPTION 'Shift claim not found'; END IF;
  IF v_claim.status='completed' THEN
    RETURN jsonb_build_object('status','completed','paid',v_claim.paid_amount,'already_settled',true);
  END IF;
  IF v_claim.status NOT IN ('claimed','unpaid') THEN RAISE EXCEPTION 'This shift cannot be settled'; END IF;

  SELECT * INTO v_shift FROM public.company_shifts WHERE id = v_claim.shift_id FOR UPDATE;
  IF NOT FOUND OR v_shift.starts_at IS NULL OR v_shift.expires_at IS NULL
    OR v_shift.duration_hours IS NULL OR v_shift.wage_per_hour IS NULL OR v_shift.wage_per_hour<=0
    OR v_shift.starts_at+v_shift.duration_hours*interval '1 hour'>v_shift.expires_at
    THEN RAISE EXCEPTION 'Invalid shift schedule or wage'; END IF;
  IF v_claim.claimed_at IS NULL OR v_claim.claimed_at>=v_shift.starts_at THEN
    RAISE EXCEPTION 'Claim was made after the shift started; contact support for review';
  END IF;
  IF now()<v_shift.starts_at+v_shift.duration_hours*interval '1 hour' THEN
    RAISE EXCEPTION 'Shift has not finished yet';
  END IF;
  IF v_shift.status NOT IN ('open','full','completed','expired') THEN
    RAISE EXCEPTION 'Shift requires review before payment';
  END IF;
  -- An unpaid claim is a previously verified on-time completion attempt.
  IF v_claim.status='claimed' AND now()>v_shift.expires_at THEN
    RAISE EXCEPTION 'Claim deadline passed; contact support for review';
  END IF;
  IF v_claim.status='unpaid' AND (v_claim.completed_at IS NULL
    OR v_claim.completed_at<v_shift.starts_at+v_shift.duration_hours*interval '1 hour'
    OR v_claim.completed_at>v_shift.expires_at) THEN
    RAISE EXCEPTION 'Unpaid claim requires manual review';
  END IF;
  v_pay := ROUND(COALESCE(v_shift.wage_per_hour,25) * COALESCE(v_shift.duration_hours,4), 2);

  SELECT balance INTO v_balance FROM public.companies WHERE id = v_shift.company_id FOR UPDATE;
  IF COALESCE(v_balance,0) < v_pay THEN
    -- Return rather than raise: an exception would roll back the unpaid status.
    UPDATE public.company_shift_claims SET status='unpaid', completed_at=COALESCE(completed_at,now()) WHERE id=p_claim_id;
    RETURN jsonb_build_object('status','unpaid','paid',0,'amount_due',v_pay);
  END IF;

  UPDATE public.companies SET balance = balance - v_pay, updated_at = now() WHERE id = v_shift.company_id;
  INSERT INTO public.company_transactions (company_id, transaction_type, amount, description, category, related_entity_id, related_entity_type)
  VALUES (v_shift.company_id, 'expense', v_pay, 'Shift wage: ' || COALESCE(v_shift.role,'staff'), 'wages', p_claim_id, 'shift_claim');

  UPDATE public.profiles SET cash = COALESCE(cash,0) + v_pay WHERE id = v_profile;

  UPDATE public.company_shift_claims
     SET status='completed', completed_at = COALESCE(completed_at,now()), paid_amount = v_pay
   WHERE id = p_claim_id;

  UPDATE public.company_shifts SET status = CASE WHEN COALESCE(slots_filled,0) >= COALESCE(slots_total,1)
      AND NOT EXISTS (SELECT 1 FROM public.company_shift_claims c WHERE c.shift_id=v_shift.id AND c.status<>'completed')
      THEN 'completed' ELSE status END, updated_at = now()
   WHERE id = v_shift.id;

  UPDATE public.company_employees
     SET shifts_completed = shifts_completed + 1, total_earned = total_earned + v_pay, updated_at = now()
   WHERE company_id = v_shift.company_id AND profile_id = v_profile AND status='active';

  RETURN jsonb_build_object('status','completed','paid',v_pay);
END;
$function$;
CREATE OR REPLACE FUNCTION public.generate_company_shifts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; v_created integer := 0; v_open integer; v_target integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('generate-company-shifts-v2',0));
  UPDATE public.company_shifts
     SET status='expired', updated_at=now()
   WHERE status IN ('open','full') AND expires_at IS NOT NULL AND expires_at < now();

  FOR r IN
    SELECT c.id, c.company_type, COALESCE(d.demand_weight,1.0)::numeric AS w
      FROM public.companies c
      LEFT JOIN public.company_type_definitions d ON d.type_key = c.company_type
     WHERE c.status='active' AND c.is_bankrupt = false
       AND COALESCE(d.supports_shifts, true) = true
  LOOP
    SELECT COUNT(*) INTO v_open FROM public.company_shifts
      WHERE company_id = r.id AND status='open' AND starts_at>now() AND expires_at>now();
    v_target := GREATEST(2, LEAST(6, CEIL(r.w * 3)::int));
    IF v_open >= v_target THEN CONTINUE; END IF;

    INSERT INTO public.company_shifts (company_id, role, description, wage_per_hour, duration_hours, slots_total, status, starts_at, expires_at)
    SELECT r.id, 'staff',
           'Auto-generated operational shift',
           ROUND((20 + (r.w * 10) + (random() * 15)::numeric), 2),
           (ARRAY[3,4,6])[1 + floor(random()*3)::int],
           1 + floor(random()*2)::int,
           'open',
           date_trunc('hour', now()) + ((1 + floor(random()*10))::int * interval '1 hour'),
           now() + interval '2 days'
      FROM generate_series(1, v_target - v_open);
    v_created := v_created + (v_target - v_open);
  END LOOP;
  RETURN v_created;
END;
$function$;

-- All claim state changes now go through the existing authenticated RPCs.
REVOKE INSERT, UPDATE, DELETE ON public.company_shift_claims FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_company_shift(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_company_shift(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.generate_company_shifts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_company_shifts() TO service_role;
REVOKE EXECUTE ON FUNCTION public.complete_company_shift(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_company_shift(uuid) TO authenticated, service_role;
