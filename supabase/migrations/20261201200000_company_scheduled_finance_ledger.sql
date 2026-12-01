-- Forward-only scheduled company postings. No historical balance adjustment.
CREATE TABLE IF NOT EXISTS public.company_scheduled_finance_postings (
  source_type text NOT NULL CHECK (source_type IN ('company_demand','company_weekly_cost')),
  source_id uuid NOT NULL,
  company_id uuid NOT NULL,
  amount_minor bigint NOT NULL,
  posting_status text NOT NULL CHECK (posting_status IN ('posted','pending')),
  pending_reason text,
  ledger_transaction_id uuid REFERENCES public.financial_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_type, source_id),
  CHECK ((source_type='company_demand' AND amount_minor>0) OR (source_type='company_weekly_cost' AND amount_minor<0)),
  CHECK ((posting_status='posted' AND ledger_transaction_id IS NOT NULL AND pending_reason IS NULL)
      OR (posting_status='pending' AND ledger_transaction_id IS NULL AND pending_reason IS NOT NULL))
);
ALTER TABLE public.company_scheduled_finance_postings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.company_scheduled_finance_postings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.company_scheduled_finance_postings TO service_role;

CREATE OR REPLACE FUNCTION public._record_company_scheduled_posting(
  p_company_id uuid, p_source_type text, p_source_id uuid, p_amount_minor bigint
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path TO public, pg_temp AS $function$
DECLARE
  a public.financial_accounts%ROWTYPE;
  v_tx uuid;
  v_reason text;
  v_key text;
  v_existing public.company_scheduled_finance_postings%ROWTYPE;
BEGIN
  IF p_amount_minor=0 THEN RETURN; END IF;
  IF p_company_id IS NULL OR p_source_id IS NULL OR p_amount_minor IS NULL OR p_source_type IS NULL
    OR NOT ((p_source_type='company_demand' AND p_amount_minor>0)
      OR (p_source_type='company_weekly_cost' AND p_amount_minor<0)) THEN
    RAISE EXCEPTION 'invalid_company_scheduled_posting';
  END IF;
  SELECT * INTO v_existing FROM public.company_scheduled_finance_postings
    WHERE source_type=p_source_type AND source_id=p_source_id;
  IF FOUND THEN
    IF v_existing.company_id<>p_company_id OR v_existing.amount_minor<>p_amount_minor THEN
      RAISE EXCEPTION 'company_scheduled_posting_conflict';
    END IF;
    RETURN;
  END IF;
  v_key:='company-scheduled:'||p_source_type||':'||p_source_id::text;
  SELECT * INTO a FROM public.financial_accounts
    WHERE owner_type='company' AND owner_id=p_company_id AND is_primary;
  IF NOT FOUND THEN
    v_reason:='missing_primary_account';
  ELSIF a.account_status<>'active' THEN
    v_reason:='inactive_primary_account';
  ELSIF a.default_currency_code<>'USD' THEN
    v_reason:='unsupported_account_currency';
  ELSIF p_amount_minor<0 AND a.available_balance_minor < -p_amount_minor THEN
    v_reason:='insufficient_ledger_funds';
  ELSE
    BEGIN
      IF p_amount_minor>0 THEN
        v_tx:=public.finance_transfer('system',NULL,'company',p_company_id,p_amount_minor,
          'company_revenue','Daily trading revenue',v_key,p_source_type,p_source_id,NULL,
          jsonb_build_object('settlement_source',p_source_type,'company_id',p_company_id));
      ELSE
        v_tx:=public.finance_transfer('company',p_company_id,'system',NULL,-p_amount_minor,
          'company_operating_expense','Weekly wages and operating costs',v_key,p_source_type,p_source_id,NULL,
          jsonb_build_object('settlement_source',p_source_type,'company_id',p_company_id));
      END IF;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM='insufficient funds' THEN v_reason:='insufficient_ledger_funds';
      ELSIF SQLERRM='account is not active' THEN v_reason:='inactive_primary_account';
      ELSE RAISE;
      END IF;
    END;
  END IF;
  INSERT INTO public.company_scheduled_finance_postings(source_type,source_id,company_id,amount_minor,posting_status,pending_reason,ledger_transaction_id)
    VALUES(p_source_type,p_source_id,p_company_id,p_amount_minor,
      CASE WHEN v_reason IS NULL THEN 'posted' ELSE 'pending' END,v_reason,v_tx);
END;
$function$;
REVOKE ALL ON FUNCTION public._record_company_scheduled_posting(uuid,text,uuid,bigint) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resolve_company_demand(target_date date DEFAULT ((now() AT TIME ZONE 'utc'::text))::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  processed integer:=0;
  r record;
  city_pop integer;
  base_customers integer;
  price_mult numeric;
  staff_mult numeric;
  law_mult numeric;
  type_weight numeric;
  rev numeric;
  sales_tax numeric;
  combined_tax numeric;
  v_tax_amount numeric;
  sku_avg_price numeric;
  behavior text;
  fallback_price numeric;
  net_rev numeric;
  v_demand_id uuid;
  v_treasury_delta bigint;
BEGIN
  IF target_date IS NULL OR target_date>(now() AT TIME ZONE 'utc')::date THEN
    RAISE EXCEPTION 'invalid_company_demand_date';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('company-scheduled-finance-v1',0));
  FOR r IN
    SELECT c.id,c.headquarters_city_id,c.company_type,c.reputation_score,s.quality_score,s.price_tier,s.capacity,s.sold_out_behavior
      FROM public.companies c JOIN public.company_storefront s ON s.company_id=c.id
     WHERE c.is_bankrupt=false AND c.status='active' AND s.is_public=true
     ORDER BY c.id FOR UPDATE OF c
  LOOP
    -- Settled days are immutable, including pre-cutover history. A retry is a no-op.
    IF EXISTS (SELECT 1 FROM public.company_demand_log WHERE company_id=r.id AND resolved_for=target_date) THEN CONTINUE; END IF;
    SELECT COALESCE(population,50000) INTO city_pop FROM public.cities WHERE id=r.headquarters_city_id;
    IF city_pop IS NULL THEN city_pop:=50000; END IF;
    SELECT COALESCE(demand_weight,1.0) INTO type_weight FROM public.company_type_definitions WHERE type_key=r.company_type;
    IF type_weight IS NULL THEN type_weight:=1.0; END IF;

    price_mult:=CASE r.price_tier WHEN 1 THEN 1.6 WHEN 2 THEN 1.3 WHEN 3 THEN 1.0 WHEN 4 THEN 0.75 WHEN 5 THEN 0.5 ELSE 1.0 END;
    staff_mult:=public.apply_player_staff_bonus(r.id);
    law_mult:=public.mayor_company_modifier(r.headquarters_city_id);
    base_customers:=GREATEST(0,FLOOR((city_pop/10000.0)*((COALESCE(r.reputation_score,50)+COALESCE(r.quality_score,50))/100.0)*price_mult*staff_mult*law_mult*type_weight))::int;
    base_customers:=LEAST(base_customers,COALESCE(r.capacity,100)*10);

    behavior:=COALESCE(r.sold_out_behavior,'hide');
    SELECT CASE WHEN SUM(CASE WHEN stock>0 OR behavior<>'hide' THEN GREATEST(stock,1) ELSE 0 END)>0
      THEN SUM(unit_price*CASE WHEN stock>0 OR behavior<>'hide' THEN GREATEST(stock,1) ELSE 0 END)/NULLIF(SUM(CASE WHEN stock>0 OR behavior<>'hide' THEN GREATEST(stock,1) ELSE 0 END),0) END
      INTO sku_avg_price
      FROM public.company_inventory WHERE company_id=r.id AND is_active=true;
    fallback_price:=CASE r.price_tier WHEN 1 THEN 18 WHEN 2 THEN 12 WHEN 3 THEN 8 WHEN 4 THEN 5 WHEN 5 THEN 3 ELSE 8 END;
    IF sku_avg_price IS NULL OR sku_avg_price<=0 THEN sku_avg_price:=fallback_price; END IF;
    rev:=ROUND(base_customers*sku_avg_price,2);

    sales_tax:=0;
    IF r.headquarters_city_id IS NOT NULL THEN
      SELECT COALESCE(cl.sales_tax_rate,0) INTO sales_tax FROM public.city_laws cl
       WHERE cl.city_id=r.headquarters_city_id AND cl.effective_from<=((target_date::timestamp+interval '12 hours') AT TIME ZONE 'UTC')
         AND (cl.effective_until IS NULL OR cl.effective_until>((target_date::timestamp+interval '12 hours') AT TIME ZONE 'UTC'))
       ORDER BY cl.effective_from DESC LIMIT 1;
      sales_tax:=COALESCE(sales_tax,0);
    END IF;
    -- City law stores percentage points (0 to 15), while demand reports use fractions.
    sales_tax:=LEAST(GREATEST(sales_tax,0),15)/100.0;
    combined_tax:=sales_tax;
    v_tax_amount:=ROUND(rev*combined_tax,2);
    net_rev:=rev-v_tax_amount;

    INSERT INTO public.company_demand_log(company_id,resolved_for,customers,revenue,demand_score,avg_unit_price,base_tax_rate,sales_tax_rate,combined_tax_rate,tax_amount,net_revenue)
    VALUES(r.id,target_date,base_customers,rev,(COALESCE(r.reputation_score,50)+COALESCE(r.quality_score,50))*price_mult*staff_mult*law_mult*type_weight,sku_avg_price,0,sales_tax,combined_tax,v_tax_amount,net_rev)
    RETURNING id INTO v_demand_id;

    UPDATE public.companies SET balance=COALESCE(balance,0)+net_rev,updated_at=now() WHERE id=r.id;

    INSERT INTO public.company_transactions(company_id,transaction_type,amount,description,category,related_entity_id,related_entity_type,created_at)
    VALUES(r.id,'income',net_rev,'Daily trading revenue','revenue',v_demand_id,'company_demand',(target_date::timestamp AT TIME ZONE 'UTC')+interval '12 hours');
    PERFORM public._record_company_scheduled_posting(r.id,'company_demand',v_demand_id,round(net_rev*100)::bigint);

    IF r.headquarters_city_id IS NOT NULL THEN
      INSERT INTO public.company_city_tax_payments(company_id,city_id,amount,tax_rate,period_start,period_end)
      VALUES(r.id,r.headquarters_city_id,v_tax_amount,combined_tax,target_date,target_date)
      ON CONFLICT(company_id,city_id,period_start,period_end) DO NOTHING;
      IF NOT FOUND THEN RAISE EXCEPTION 'company_demand_tax_receipt_conflict'; END IF;
      v_treasury_delta:=ROUND(v_tax_amount)::bigint;
      IF v_treasury_delta<>0 THEN
        UPDATE public.city_treasury SET balance=balance+v_treasury_delta,total_tax_collected=total_tax_collected+v_treasury_delta,updated_at=now()
         WHERE city_id=r.headquarters_city_id;
        INSERT INTO public.city_treasury_ledger(city_id,type,amount,description)
        VALUES(r.headquarters_city_id,'tax',v_treasury_delta,'Sales tax @ '||ROUND(combined_tax*100,2)||'%');
      END IF;
    END IF;
    processed:=processed+1;
  END LOOP;
  RETURN processed;
END;
$function$;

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
    SELECT COALESCE(SUM(salary),0) INTO v_wages FROM public.company_employees WHERE company_id=r.id AND status='active';
    v_wages:=ROUND(GREATEST(v_wages,0),2); v_ops:=ROUND(GREATEST(COALESCE(r.weekly_operating_costs,0),0),2); v_total:=v_wages+v_ops; v_net:=v_revenue-v_total; v_unpaid:=0;
    v_paid:=LEAST(v_total,GREATEST(0,TRUNC(COALESCE(r.balance,0),2)));
    v_unpaid:=v_total-v_paid;
    UPDATE public.companies SET balance=COALESCE(balance,0)-v_paid,negative_balance_since=CASE WHEN COALESCE(balance,0)-v_paid<0 THEN COALESCE(negative_balance_since,now()) ELSE NULL END,updated_at=now() WHERE id=r.id;
    INSERT INTO public.company_weekly_finance_records(company_id,week_start,week_end,gross_revenue,staff_wage_costs,total_costs,net_profit,balance_after,unpaid_amount,processing_status)
    SELECT r.id,v_week_start,v_week_end,v_revenue,v_wages,v_total,v_net,(SELECT balance FROM public.companies WHERE id=r.id),v_unpaid,CASE WHEN v_unpaid>0 THEN 'partial' ELSE 'processed' END RETURNING id INTO v_record_id;
    IF v_paid>0 THEN
      INSERT INTO public.company_transactions(company_id,transaction_type,amount,description,category,related_entity_type,related_entity_id)
      VALUES(r.id,'expense',v_paid,'Weekly wages and operating costs','operations','company_weekly_cost',v_record_id);
      PERFORM public._record_company_scheduled_posting(r.id,'company_weekly_cost',v_record_id,-round(v_paid*100)::bigint);
    END IF;
    v_count:=v_count+1;
  END LOOP;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_company_demand(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_company_weekly_finances() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_company_demand(date) TO service_role;
GRANT EXECUTE ON FUNCTION public.process_company_weekly_finances() TO service_role;
