-- Keep booking, cancellation, participation and attendance behind the
-- existing authorized RPCs. The service worker owns status transitions.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.band_rehearsals, public.band_rehearsal_participants
  FROM PUBLIC, anon, authenticated;

-- Internal seeding and contribution capture are invoked by existing
-- SECURITY DEFINER triggers; they are not player-facing actions.
REVOKE ALL ON FUNCTION public.seed_rehearsal_participants(uuid),
  public.capture_contributions_for_rehearsal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_rehearsal_participants(uuid),
  public.capture_contributions_for_rehearsal(uuid) TO service_role;

-- The existing owner/manager checks in these player-facing RPCs remain.
REVOKE EXECUTE ON FUNCTION public.respond_to_rehearsal_invitation(uuid,text),
  public.finalise_rehearsal_attendance(uuid,jsonb),
  public.request_rehearsal_attendance_correction(uuid,text,text),
  public.resolve_rehearsal_attendance_correction(uuid,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_rehearsal_invitation(uuid,text),
  public.finalise_rehearsal_attendance(uuid,jsonb),
  public.request_rehearsal_attendance_correction(uuid,text,text),
  public.resolve_rehearsal_attendance_correction(uuid,text,text)
  TO authenticated;

-- A paid booking must match the rehearsal, payer, band, funding key,
-- payment source and cost. A refunded or not-yet-due booking is not
-- sufficient evidence for the existing learning XP trigger.
CREATE OR REPLACE FUNCTION public.is_verified_rehearsal_learning_completion(p_rehearsal_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
    auth.jwt()->>'role',nullif(current_setting('role',true),'none')) = 'service_role'
    AND EXISTS (
      SELECT 1
      FROM public.band_rehearsals r
      JOIN public.booking_payments bp ON bp.booking_id=r.id AND bp.booking_type='rehearsal'
      WHERE r.id=p_rehearsal_id
        AND r.scheduled_start IS NOT NULL AND r.scheduled_end IS NOT NULL
        AND r.scheduled_end > r.scheduled_start AND r.scheduled_end <= now()
        AND r.scheduled_start >= r.created_at - interval '5 minutes'
        AND bp.band_id=r.band_id AND bp.profile_id=r.payment_profile_id
        AND bp.idempotency_key=r.funding_idempotency_key
        AND bp.payment_source=r.payment_source
        AND bp.amount_minor>0 AND bp.amount_minor=r.total_cost::bigint*100
        AND coalesce(bp.refunded_amount_minor,0)=0 AND bp.refunded_at IS NULL
    );
$$;
REVOKE ALL ON FUNCTION public.is_verified_rehearsal_learning_completion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_verified_rehearsal_learning_completion(uuid) TO service_role;

DO $verify$
DECLARE
  v_role text;
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['public.band_rehearsals','public.band_rehearsal_participants'] LOOP
    FOREACH v_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_any_column_privilege(v_role,v_table,'INSERT')
         OR has_any_column_privilege(v_role,v_table,'UPDATE')
         OR has_table_privilege(v_role,v_table,'DELETE')
         OR has_table_privilege(v_role,v_table,'TRUNCATE')
         OR has_any_column_privilege(v_role,v_table,'REFERENCES')
         OR has_table_privilege(v_role,v_table,'TRIGGER') THEN
        RAISE EXCEPTION 'Unexpected write privilege: % on %', v_role,v_table;
      END IF;
    END LOOP;
    IF NOT has_table_privilege('authenticated',v_table,'SELECT')
       OR NOT has_table_privilege('service_role',v_table,'UPDATE')
       OR NOT has_table_privilege('service_role',v_table,'INSERT')
       OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=to_regclass(v_table) AND relrowsecurity) THEN
      RAISE EXCEPTION 'Rehearsal read, worker or RLS permissions changed unexpectedly: %',v_table;
    END IF;
  END LOOP;
END;
$verify$;
