-- Manual forward-only repair, dependent on PR #4880 being installed.
-- Apply in a single transaction after disposable DB verification. No scheduler
-- changes or historical replay. Payroll and overhead must be deployed together.
BEGIN;
DO $gate$
BEGIN
 IF to_regclass('public.company_scheduled_finance_postings') IS NULL OR
    position('_record_company_scheduled_posting' in pg_get_functiondef('public.process_company_weekly_finances()'::regprocedure))=0
 THEN RAISE EXCEPTION 'Scheduled finance ledger migration must be installed first'; END IF;
 IF EXISTS (SELECT 1 FROM public.company_employees e WHERE e.status IN ('active','suspended_unpaid') AND NOT EXISTS (
    SELECT 1 FROM public.company_employment_contracts c WHERE c.employment_id=e.id AND c.status IN ('trial','active','suspended_unpaid','disputed')))
 THEN RAISE EXCEPTION 'Legacy employees without contracts require reconciliation before cutover'; END IF;
END;
$gate$;

CREATE OR REPLACE FUNCTION public.process_company_weekly_finances()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r record;
  v_week_start date:=(date_trunc('week', (now() AT TIME ZONE 'utc')-interval '7 days'))::date;
  v_week_end date:=v_week_start+6;
  v_revenue numeric; v_wages numeric; v_ops numeric; v_total numeric; v_net numeric;
  v_unpaid numeric; v_count integer:=0; v_paid numeric; v_record_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('company-scheduled-finance-v1',0));
  FOR r IN SELECT id,balance,weekly_operating_costs FROM public.companies WHERE status='active' AND is_bankrupt=false ORDER BY id FOR UPDATE
  LOOP
    IF EXISTS(SELECT 1 FROM public.company_weekly_finance_records WHERE company_id=r.id AND week_start=v_week_start) THEN CONTINUE; END IF;
    SELECT COALESCE(SUM(COALESCE(net_revenue,revenue)),0) INTO v_revenue FROM public.company_demand_log WHERE company_id=r.id AND resolved_for BETWEEN v_week_start AND v_week_end;
    -- Permanent wages are obligations of the employment payroll processor only.
    -- This job must never deduct a salary without paying the employee.
    v_wages:=0;
    v_wages:=ROUND(GREATEST(v_wages,0),2); v_ops:=ROUND(GREATEST(COALESCE(r.weekly_operating_costs,0),0),2); v_total:=v_wages+v_ops; v_net:=v_revenue-v_total; v_unpaid:=0;
    v_paid:=LEAST(v_total,GREATEST(0,TRUNC(COALESCE(r.balance,0),2)));
    v_unpaid:=v_total-v_paid;
    UPDATE public.companies SET balance=COALESCE(balance,0)-v_paid,negative_balance_since=CASE WHEN COALESCE(balance,0)-v_paid<0 THEN COALESCE(negative_balance_since,now()) ELSE NULL END,updated_at=now() WHERE id=r.id;
    INSERT INTO public.company_weekly_finance_records(company_id,week_start,week_end,gross_revenue,staff_wage_costs,total_costs,net_profit,balance_after,unpaid_amount,processing_status,performance_modifiers)
    SELECT r.id,v_week_start,v_week_end,v_revenue,v_wages,v_total,v_net,(SELECT balance FROM public.companies WHERE id=r.id),v_unpaid,CASE WHEN v_unpaid>0 THEN 'partial' ELSE 'processed' END,jsonb_build_object('overhead_only',1) RETURNING id INTO v_record_id;
    IF v_paid>0 THEN
      INSERT INTO public.company_transactions(company_id,transaction_type,amount,description,category,related_entity_type,related_entity_id)
      VALUES(r.id,'expense',v_paid,'Weekly fixed operating costs','operations','company_weekly_cost',v_record_id);
      PERFORM public._record_company_scheduled_posting(r.id,'company_weekly_cost',v_record_id,-round(v_paid*100)::bigint);
    END IF;
    v_count:=v_count+1;
  END LOOP;
  RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.process_company_weekly_finances() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_company_weekly_finances() TO service_role;
COMMIT;
