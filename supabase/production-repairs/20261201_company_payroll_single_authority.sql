-- Manual payroll cutover proposal. Apply after #4897 guards and fixed-overhead
-- repair, before enabling any scheduler. No invocation or historical replay here.
BEGIN;
DO $gate$
BEGIN
 IF position('overhead_only' in pg_get_functiondef('public.process_company_weekly_finances()'::regprocedure))=0 THEN
  RAISE EXCEPTION 'Fixed overhead authority repair required';
 END IF;
END;
$gate$;
CREATE OR REPLACE FUNCTION public.company_salary_for_week_minor(p_salary bigint,p_start timestamptz,p_end timestamptz,p_week date)
RETURNS bigint LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path TO 'pg_catalog'
AS $salary$
 SELECT CASE WHEN p_salary IS NULL OR p_salary<0 OR p_start IS NULL OR p_week IS NULL OR extract(isodow from p_week)<>1 THEN NULL
 ELSE round(p_salary::numeric * greatest(0,extract(epoch from (
   least(coalesce(p_end,'infinity'::timestamptz),((p_week+7)::timestamp AT TIME ZONE 'UTC'))
   - greatest(p_start,(p_week::timestamp AT TIME ZONE 'UTC'))
 )))/604800)::bigint END
$salary$;
REVOKE ALL ON FUNCTION public.company_salary_for_week_minor(bigint,timestamptz,timestamptz,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.company_salary_for_week_minor(bigint,timestamptz,timestamptz,date) TO service_role;

CREATE OR REPLACE FUNCTION public.process_company_employment_payroll(p_week_start date DEFAULT (date_trunc('week'::text, (now() - '7 days'::interval)))::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  contract public.company_employment_contracts;
  payroll_id uuid;
  prior_payroll public.company_employment_payroll;
  first_attempt boolean;
  salary_due bigint;
  company_cash numeric;
  company_account public.financial_accounts;
  player_account public.financial_accounts;
  city_account public.financial_accounts;
  player_cash bigint;
  posting_key text;
  bonus_due bigint;
  total_due bigint;
  transaction_id uuid;
  tax_transaction_id uuid;
  company_city_id uuid;
  v_withholding record;
  failure_code text;
  paid_count integer := 0;
  unpaid_count integer := 0;
  skipped_count integer := 0;
begin
  if p_week_start is null
    or p_week_start <> date_trunc('week', p_week_start::timestamp)::date
    or p_week_start >= date_trunc('week', timezone('utc', now()))::date then
    raise exception 'INVALID_PAYROLL_WEEK';
  end if;

  IF position('overhead_only' in pg_get_functiondef('public.process_company_weekly_finances()'::regprocedure))=0 THEN RAISE EXCEPTION 'PAYROLL_OVERHEAD_CUTOVER_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('company-scheduled-finance-v1',0));
  PERFORM pg_advisory_xact_lock(hashtextextended('company-employment-payroll-v1',0));
  for contract in
    select *
    from public.company_employment_contracts
    where status in ('trial', 'active', 'suspended_unpaid', 'disputed')
      and starts_at < ((p_week_start+7)::timestamp AT TIME ZONE 'UTC')
      and (ends_at is null or ends_at > (p_week_start::timestamp AT TIME ZONE 'UTC'))
    order by id
    for update skip locked
  loop
    select coalesce(sum(bonus_due_minor), 0) into bonus_due
    from public.company_employment_task_evidence
    where contract_id = contract.id and payroll_week = p_week_start;
    salary_due := public.company_salary_for_week_minor(contract.weekly_salary_minor,contract.starts_at,contract.ends_at,p_week_start);
    total_due := salary_due + bonus_due;
    posting_key := 'employment-payroll:'||contract.id::text||':'||p_week_start::text;
    first_attempt := false;
    payroll_id := null;

    insert into public.company_employment_payroll (
      contract_id, week_start, salary_due_minor, bonus_due_minor,
      total_due_minor, paid_minor, status, failure_reason
    ) values (
      contract.id, p_week_start, salary_due, bonus_due,
      total_due, 0, 'unpaid', 'processing'
    ) on conflict (contract_id, week_start) do nothing
    returning id into payroll_id;

    if payroll_id is null then
      select * into prior_payroll from public.company_employment_payroll
        where contract_id=contract.id and week_start=p_week_start for update;
      -- Paid and partial historical rows are never replayed. Freeze amounts on retry.
      if not found or prior_payroll.status<>'unpaid' or prior_payroll.paid_minor<>0
        or prior_payroll.payment_transaction_id is not null then
        skipped_count := skipped_count + 1;
        continue;
      end if;
      payroll_id:=prior_payroll.id;
      salary_due:=prior_payroll.salary_due_minor;
      bonus_due:=prior_payroll.bonus_due_minor;
      total_due:=prior_payroll.total_due_minor;
    else
      first_attempt:=true;
    end if;

    begin
      transaction_id := null;
      tax_transaction_id := null;
      if total_due > 0 then
        -- Funded salary reserves are NOT normal payroll funding until their release
        -- and tax treatment are reconciled. Preserve them and surface the blocker.
        if contract.reserve_status='funded' or exists(select 1 from public.social_contract_escrow e where e.id=contract.reserve_escrow_id and e.status='funded') then
          raise exception 'PAYROLL_RESERVE_REVIEW_REQUIRED';
        end if;
        if exists(select 1 from public.company_weekly_finance_records w where w.company_id=contract.company_id and w.week_start=p_week_start and w.staff_wage_costs>0) then
          raise exception 'LEGACY_WAGE_DEDUCTION_REVIEW_REQUIRED';
        end if;
        if exists(select 1 from public.financial_transactions f where f.idempotency_key in (posting_key,'employment-payroll-tax:'||contract.id::text||':'||p_week_start::text))
          or exists(select 1 from public.player_income_tax_receipts t where t.source_key=posting_key)
          or exists(select 1 from public.company_transactions t where t.related_entity_type='employment_payroll' and t.related_entity_id=payroll_id) then
          raise exception 'PAYROLL_EXISTING_POSTING_REVIEW_REQUIRED';
        end if;
        select balance,headquarters_city_id into company_cash,company_city_id from public.companies
          where id=contract.company_id for update;
        if not found or company_cash is null then raise exception 'PAYROLL_COMPANY_ACCOUNT_UNAVAILABLE'; end if;
        select cash into player_cash from public.profiles where id=contract.employee_profile_id for update;
        if not found or player_cash is null then raise exception 'PAYROLL_PLAYER_ACCOUNT_UNAVAILABLE'; end if;
        select * into company_account from public.financial_accounts where owner_type='company' and owner_id=contract.company_id and is_primary for update;
        if not found or company_account.account_status<>'active' or company_account.default_currency_code<>'USD'
          or company_account.current_balance_minor::numeric<>company_cash*100 then
          raise exception 'PAYROLL_COMPANY_ACCOUNT_RECONCILIATION_REQUIRED';
        end if;
        select * into player_account from public.financial_accounts where owner_type='player' and owner_id=contract.employee_profile_id and is_primary for update;
        if not found or player_account.account_status<>'active' or player_account.default_currency_code<>'USD'
          or trunc(player_account.current_balance_minor::numeric/100)<>player_cash then
          raise exception 'PAYROLL_PLAYER_ACCOUNT_RECONCILIATION_REQUIRED';
        end if;
        if company_account.available_balance_minor<total_due or company_cash*100<total_due then
          raise exception 'insufficient company funds';
        end if;
        select * into v_withholding from public.withhold_player_income_tax(
          contract.employee_profile_id,total_due,'company_wage',
          'employment-payroll:'||contract.id::text||':'||p_week_start::text,company_city_id);
        if v_withholding.net_minor > 0 then
          transaction_id := public.finance_transfer(
            'company'::public.financial_owner_type,
            contract.company_id,
            'player'::public.financial_owner_type,
            contract.employee_profile_id,
            v_withholding.net_minor,
            'wage_payment'::public.financial_transaction_category,
            'Employment payroll (net of income tax)',
            'employment-payroll:' || contract.id::text || ':' || p_week_start::text,
            'employment_contract',
            contract.id,
            null,
            jsonb_build_object(
              'week_start',p_week_start,'salary_minor',salary_due,
              'bonus_minor',bonus_due,'gross_minor',total_due,
              'income_tax_minor',v_withholding.tax_minor,
              'tax_receipt_id',v_withholding.receipt_id
            )
          );
          update public.financial_transactions
          set tax_amount_minor=v_withholding.tax_minor
          where id=transaction_id;
        end if;
        if v_withholding.tax_minor > 0 then
          select * into city_account from public.financial_accounts where owner_type='city' and owner_id=v_withholding.withholding_city_id and is_primary for update;
          if not found or city_account.account_status<>'active' or city_account.default_currency_code<>'USD' then
            raise exception 'PAYROLL_CITY_ACCOUNT_UNAVAILABLE';
          end if;
          tax_transaction_id := public.finance_transfer(
            'company'::public.financial_owner_type,contract.company_id,
            'city'::public.financial_owner_type,v_withholding.withholding_city_id,
            v_withholding.tax_minor,'tax_placeholder'::public.financial_transaction_category,
            'Employment income tax remittance',
            'employment-payroll-tax:'||contract.id::text||':'||p_week_start::text,
            'employment_contract',contract.id,null,
            jsonb_build_object('week_start',p_week_start,'tax_receipt_id',v_withholding.receipt_id)
          );
        end if;
        -- Canonical ledger transfers above charge the gross amount; mirror the
        -- same debit once in the legacy company cash and expense history.
        update public.companies set balance=balance-total_due::numeric/100,
          negative_balance_since=null,updated_at=now() where id=contract.company_id;
        insert into public.company_transactions(company_id,transaction_type,category,amount,description,related_entity_type,related_entity_id)
        values(contract.company_id,'salary','wages',total_due::numeric/100,'Permanent employment payroll','employment_payroll',payroll_id);
        if not exists(select 1 from public.financial_accounts a join public.companies c on c.id=contract.company_id
          where a.id=company_account.id and a.current_balance_minor::numeric=c.balance*100 and c.balance=company_cash-total_due::numeric/100)
        then raise exception 'PAYROLL_GROSS_DEBIT_MISMATCH'; end if;
      end if;

      update public.company_employment_payroll
      set paid_minor = total_due,
          status = 'paid',
          payment_transaction_id = transaction_id,
          failure_reason = null,
          processed_at = timezone('utc', now())
      where id = payroll_id;

      update public.company_employment_contracts
      set consecutive_unpaid_weeks = case when exists(select 1 from public.company_employment_payroll p where p.contract_id=contract.id and p.paid_minor<p.total_due_minor) then consecutive_unpaid_weeks else 0 end,
          status = case
            when status = 'suspended_unpaid' and not exists(select 1 from public.company_employment_payroll p where p.contract_id=contract.id and p.paid_minor<p.total_due_minor) then 'active'
            when status = 'trial' and trial_ends_at is not null and trial_ends_at <= timezone('utc', now()) then 'active'
            else status
          end,
          updated_at = timezone('utc', now())
      where id = contract.id;

      update public.company_employees
      set total_earned = coalesce(total_earned, 0) + (total_due::numeric / 100),
          status = case when exists(select 1 from public.company_employment_payroll p where p.contract_id=contract.id and p.paid_minor<p.total_due_minor) then 'suspended_unpaid' else 'active' end,
          updated_at = timezone('utc', now())
      where id = contract.employment_id;

      insert into public.social_contract_events (
        contract_id, event_type, actor_kind, contract_version, evidence, idempotency_key
      ) values (
        contract.social_contract_id, 'employment_payroll_paid', 'system', 1,
        jsonb_build_object('week_start', p_week_start, 'amount_minor', total_due, 'transaction_id', transaction_id),
        'employment-payroll:' || contract.id::text || ':' || p_week_start::text
      ) on conflict do nothing;

      paid_count := paid_count + 1;
    exception when others then
      failure_code := case
        when sqlerrm='PAYROLL_RESERVE_REVIEW_REQUIRED' then 'reserve_review_required'
        when sqlerrm='LEGACY_WAGE_DEDUCTION_REVIEW_REQUIRED' then 'legacy_wage_deduction_review_required'
        when sqlerrm='PAYROLL_EXISTING_POSTING_REVIEW_REQUIRED' then 'existing_posting_review_required'
        when sqlerrm ilike '%insufficient%' then 'insufficient_company_funds'
        when sqlerrm ilike '%account%' then 'company_finance_account_unavailable'
        else 'payroll_transfer_failed'
      end;

      update public.company_employment_payroll
      set status = 'unpaid',
          paid_minor = 0,
          payment_transaction_id = null,
          failure_reason = failure_code,
          processed_at = timezone('utc', now())
      where id = payroll_id;

      update public.company_employment_contracts
      set consecutive_unpaid_weeks = consecutive_unpaid_weeks + case when first_attempt then 1 else 0 end,
          status = case when status = 'disputed' then 'disputed' else 'suspended_unpaid' end,
          updated_at = timezone('utc', now())
      where id = contract.id;

      update public.company_employees
      set status = 'suspended_unpaid', updated_at = timezone('utc', now())
      where id = contract.employment_id;

      insert into public.social_contract_events (
        contract_id, event_type, actor_kind, contract_version, evidence, idempotency_key
      ) values (
        contract.social_contract_id, 'employment_non_payment', 'system', 1,
        jsonb_build_object('week_start', p_week_start, 'amount_minor', total_due, 'failure_code', failure_code),
        'employment-non-payment:' || contract.id::text || ':' || p_week_start::text
      ) on conflict do nothing;

      unpaid_count := unpaid_count + 1;
    end;
  end loop;

  return jsonb_build_object(
    'week_start', p_week_start,
    'paid_contracts', paid_count,
    'unpaid_contracts', unpaid_count,
    'skipped_contracts', skipped_count
  );
end;
$function$;
REVOKE ALL ON FUNCTION public.process_company_employment_payroll(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_company_employment_payroll(date) TO service_role;
COMMIT;
