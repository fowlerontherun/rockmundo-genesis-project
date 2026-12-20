-- Fence the final payout-input snapshot without changing payout or reward RPCs.
CREATE FUNCTION public.save_claimed_gig_outcome(
  p_gig_id uuid, p_outcome_id uuid, p_claimed_at timestamptz, p_outcome jsonb
)
RETURNS text
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  gig public.gigs%ROWTYPE;
  final_outcome public.gig_outcomes%ROWTYPE;
BEGIN
  SELECT g.* INTO gig FROM public.gigs g WHERE g.id = p_gig_id FOR UPDATE;
  IF NOT FOUND
    OR gig.status NOT IN ('in_progress', 'ready_for_completion', 'processing_outcome')
    OR p_claimed_at IS NULL
    OR gig.completion_claimed_at IS DISTINCT FROM p_claimed_at
    OR gig.completion_claimed_at <= clock_timestamp() - interval '5 minutes'
  THEN
    RETURN 'claim_lost';
  END IF;

  -- Typed input with an explicit field allowlist: caller cannot set identity,
  -- completion time or results belonging to another gig.
  final_outcome := jsonb_populate_record(NULL::public.gig_outcomes, p_outcome);
  UPDATE public.gig_outcomes AS o
  SET
    overall_rating = final_outcome.overall_rating,
    performance_grade = final_outcome.performance_grade,
    merch_revenue = final_outcome.merch_revenue,
    merch_items_sold = final_outcome.merch_items_sold,
    total_revenue = final_outcome.total_revenue,
    venue_cost = final_outcome.venue_cost,
    crew_cost = final_outcome.crew_cost,
    equipment_cost = final_outcome.equipment_cost,
    total_costs = final_outcome.total_costs,
    net_profit = final_outcome.net_profit,
    fame_gained = final_outcome.fame_gained,
    chemistry_change = final_outcome.chemistry_change,
    equipment_quality_avg = final_outcome.equipment_quality_avg,
    crew_skill_avg = final_outcome.crew_skill_avg,
    band_chemistry_level = final_outcome.band_chemistry_level,
    member_skill_avg = final_outcome.member_skill_avg,
    new_followers = final_outcome.new_followers,
    casual_fans_gained = final_outcome.casual_fans_gained,
    dedicated_fans_gained = final_outcome.dedicated_fans_gained,
    superfans_gained = final_outcome.superfans_gained,
    tout_attendance_reduction = final_outcome.tout_attendance_reduction,
    production_breakdown = final_outcome.production_breakdown,
    soundcheck_breakdown = final_outcome.soundcheck_breakdown,
    production_incidents = final_outcome.production_incidents,
    xp_breakdown = final_outcome.xp_breakdown,
    completed_at = clock_timestamp()
  WHERE o.id = p_outcome_id
    AND o.gig_id = p_gig_id
    AND o.completed_at IS NULL;
  IF FOUND THEN RETURN 'saved'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.gig_outcomes o
    WHERE o.id = p_outcome_id AND o.gig_id = p_gig_id AND o.completed_at IS NOT NULL
  ) THEN
    RETURN 'already_saved';
  END IF;
  RETURN 'outcome_missing';
END;
$function$;

REVOKE ALL ON FUNCTION public.save_claimed_gig_outcome(uuid, uuid, timestamptz, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_claimed_gig_outcome(uuid, uuid, timestamptz, jsonb)
  TO service_role;

COMMENT ON FUNCTION public.save_claimed_gig_outcome(uuid, uuid, timestamptz, jsonb)
  IS 'Persists the payout and rewards snapshot once, only for the current unexpired gig completion claim.';
NOTIFY pgrst, 'reload schema';
