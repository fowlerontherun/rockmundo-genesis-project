-- Production hotfix, applied 2026-12-01. Re-runnable and superseded by
-- 20261201200000_company_scheduled_finance_ledger.sql (PR #4880).
-- This changes the function only; never replay historical settlements.
DO $repair$
DECLARE v_old text; v_new text;
BEGIN
  SELECT pg_get_functiondef('public.resolve_company_demand(date)'::regprocedure) INTO v_old;
  IF position('sales_tax:=LEAST(GREATEST(sales_tax,0),15)/100.0;' in v_old)>0 THEN
    RAISE NOTICE 'Tax fix already installed; skipping';
    RETURN;
  END IF;
  IF position('combined_tax:=LEAST(GREATEST(sales_tax,0),0.95);' in v_old)=0
    OR position('BEGIN' || chr(10) || '  FOR r IN' in v_old)=0
    OR position('WHERE c.is_bankrupt=false AND c.status=''active'' AND s.is_public=true' || chr(10) || '  LOOP' in v_old)=0
    OR position('cl.effective_from<=now() AND (cl.effective_until IS NULL OR cl.effective_until>now())' in v_old)=0
    THEN RAISE EXCEPTION 'Unexpected company resolver definition; refusing patch'; END IF;
  v_new:=replace(v_old,'combined_tax:=LEAST(GREATEST(sales_tax,0),0.95);',
    'sales_tax:=LEAST(GREATEST(sales_tax,0),15)/100.0;'||chr(10)||'    combined_tax:=sales_tax;');
  v_new:=replace(v_new,'BEGIN'||chr(10)||'  FOR r IN',
    'BEGIN'||chr(10)||'  IF target_date IS NULL OR target_date>(now() AT TIME ZONE ''utc'')::date THEN RAISE EXCEPTION ''invalid_company_demand_date''; END IF;'||chr(10)||'  PERFORM pg_advisory_xact_lock(hashtextextended(''company-scheduled-finance-v1'',0));'||chr(10)||'  FOR r IN');
  v_new:=replace(v_new,'WHERE c.is_bankrupt=false AND c.status=''active'' AND s.is_public=true'||chr(10)||'  LOOP',
    'WHERE c.is_bankrupt=false AND c.status=''active'' AND s.is_public=true'||chr(10)||'     ORDER BY c.id FOR UPDATE OF c'||chr(10)||'  LOOP'||chr(10)||'    IF EXISTS (SELECT 1 FROM public.company_demand_log WHERE company_id=r.id AND resolved_for=target_date) THEN CONTINUE; END IF;');
  v_new:=replace(v_new,'cl.effective_from<=now() AND (cl.effective_until IS NULL OR cl.effective_until>now())',
    'cl.effective_from<=((target_date::timestamp+interval ''12 hours'') AT TIME ZONE ''UTC'') AND (cl.effective_until IS NULL OR cl.effective_until>((target_date::timestamp+interval ''12 hours'') AT TIME ZONE ''UTC''))');
  IF v_new=v_old OR position('sales_tax:=LEAST(GREATEST(sales_tax,0),15)/100.0;' in v_new)=0 THEN RAISE EXCEPTION 'Tax patch failed'; END IF;
  EXECUTE v_new;
END;
$repair$;
