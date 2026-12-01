-- Manual production-repair proposal. Do not enable payroll cron here.
-- Based on live functions as of 2026-12-01; review against deployed definitions.
CREATE OR REPLACE FUNCTION public.apply_to_company_vacancy(p_vacancy_id uuid, p_message text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_profile uuid := public.current_profile_id_safe();
  v_vac public.company_vacancies;
  v_company_owner_profile uuid;
  v_profile_city uuid;
  v_reputation integer := 0;
  v_score integer := 50;
  v_id uuid;
  v_skill text;
  v_needed integer;
  v_have integer;
  v_total integer := 0;
  v_met integer := 0;
begin
  if v_profile is null then raise exception 'No active character'; end if;
  select * into v_vac from public.company_vacancies where id=p_vacancy_id for share;
  if v_vac.id is null then raise exception 'Vacancy not found'; end if;
  if not exists(select 1 from public.companies c where c.id=v_vac.company_id and c.status='active' and not coalesce(c.is_bankrupt,false)) then raise exception 'Company is not operating'; end if;
  if exists(select 1 from public.companies c where c.id=v_vac.company_id and c.owner_id=auth.uid()) then raise exception 'You cannot apply to your own company'; end if;
  if v_vac.status not in ('open','advertised','published','active') then raise exception 'This vacancy is not accepting applications'; end if;
  if v_vac.closes_at is not null and v_vac.closes_at < now() then raise exception 'This vacancy has closed'; end if;
  if coalesce(v_vac.positions_filled,0) >= coalesce(v_vac.positions_available,1) then raise exception 'All positions have been filled'; end if;

  select current_city_id into v_profile_city from public.profiles where id=v_profile;
  if v_vac.location_city_id is not null and v_profile_city is distinct from v_vac.location_city_id then
    raise exception 'You must be in the vacancy city to apply';
  end if;

  select p.id into v_company_owner_profile
  from public.companies c join public.profiles p on p.user_id=c.owner_id
  where c.id=v_vac.company_id and coalesce(p.is_active,true)
  order by p.created_at limit 1;
  if v_company_owner_profile is not null and public.are_profiles_blocked(v_profile,v_company_owner_profile) then
    raise exception 'This company is not available for applications' using errcode='42501';
  end if;

  select coalesce(sum(delta),0)::integer into v_reputation
  from public.social_contract_reputation_events where profile_id=v_profile;
  if v_reputation < coalesce(v_vac.minimum_reputation_score,0) then
    raise exception 'Your verified reputation does not meet this vacancy requirement';
  end if;

  if exists(select 1 from public.company_job_applications where vacancy_id=p_vacancy_id and applicant_profile_id=v_profile and status in ('pending','application_submitted','shortlisted','offer_made')) then
    raise exception 'You already have an open application for this role';
  end if;
  if exists(select 1 from public.company_employees where company_id=v_vac.company_id and profile_id=v_profile and status='active') then
    raise exception 'You already work for this company';
  end if;

  for v_skill,v_needed in select key,greatest(0,(value)::text::numeric::int) from jsonb_each(coalesce(v_vac.minimum_skill_levels,'{}'::jsonb)) loop
    v_total:=v_total+1;
    select coalesce(max(current_level),0) into v_have from public.skill_progress where profile_id=v_profile and skill_slug=v_skill;
    if v_have < v_needed then raise exception 'You do not meet the minimum skill requirement for %',v_skill; end if;
    v_met:=v_met+1;
  end loop;
  if v_total>0 then v_score:=20+((v_met::numeric/v_total)*80)::int; end if;
  v_score:=least(100,greatest(0,v_score + least(20,greatest(0,v_reputation))));

  insert into public.company_job_applications(vacancy_id,applicant_profile_id,status,suitability_score,message)
  values(p_vacancy_id,v_profile,'pending',v_score,nullif(trim(coalesce(p_message,'')),'')) returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.offer_company_vacancy_to_player(p_vacancy_id uuid, p_target_profile_id uuid, p_message text DEFAULT NULL::text)
 RETURNS company_job_applications
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.company_vacancies%rowtype; app public.company_job_applications%rowtype; v_target_user uuid; v_score integer:=50;
begin
 select * into v from public.company_vacancies where id=p_vacancy_id for update;
 if v.id is null then raise exception 'Vacancy not found'; end if;
 if not public.is_company_manager(v.company_id) then raise exception 'Not authorised to offer this job'; end if;
 if v.status<>'open' or (v.closes_at is not null and v.closes_at<=now()) or coalesce(v.positions_filled,0)>=coalesce(v.positions_available,1) then raise exception 'Vacancy has no available positions'; end if;
 if not exists(select 1 from public.companies c where c.id=v.company_id and c.status='active' and not coalesce(c.is_bankrupt,false)) then raise exception 'Company is not operating'; end if;
 select user_id into v_target_user from public.profiles where id=p_target_profile_id and died_at is null and deleted_at is null;
 if v_target_user is null then raise exception 'Player not found'; end if;
 if v_target_user=auth.uid() then raise exception 'You cannot offer a company job to your own character'; end if;
 if public.are_profiles_blocked(public.current_profile_id(),p_target_profile_id) then raise exception 'This player is unavailable'; end if;
 if exists(select 1 from public.company_employees ce where ce.company_id=v.company_id and ce.profile_id=p_target_profile_id and ce.status='active') then raise exception 'This player already works for the company'; end if;
 select * into app from public.company_job_applications where vacancy_id=p_vacancy_id and applicant_profile_id=p_target_profile_id and status in('pending','application_submitted','offer_made','offered') order by created_at desc limit 1 for update;
 if app.id is not null and app.status='offer_made' then raise exception 'An offer already exists for this applicant'; end if;
 if app.id is null then insert into public.company_job_applications(vacancy_id,applicant_profile_id,status,suitability_score,message,offer_expires_at) values(p_vacancy_id,p_target_profile_id,'offer_made',v_score,nullif(btrim(p_message),''),now()+interval '7 days') returning * into app;
 else update public.company_job_applications set status='offer_made',message=coalesce(nullif(btrim(p_message),''),message),offer_expires_at=now()+interval '7 days',updated_at=now() where id=app.id returning * into app; end if;
 return app;
end $function$;

CREATE OR REPLACE FUNCTION public.review_company_application(p_application_id uuid, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_company uuid;
  v_status text;
  v_applicant uuid;
  v_actor uuid:=public.current_profile_id_safe();
begin
  select v.company_id,a.status,a.applicant_profile_id into v_company,v_status,v_applicant
  from public.company_job_applications a join public.company_vacancies v on v.id=a.vacancy_id where a.id=p_application_id for update;
  if v_company is null or not public.is_company_manager(v_company) then raise exception 'Not authorised' using errcode='42501'; end if;
  if v_actor is not null and public.are_profiles_blocked(v_actor,v_applicant) then raise exception 'This applicant is unavailable' using errcode='42501'; end if;

  if p_action='shortlist' then
    if v_status not in ('pending','application_submitted') then raise exception 'Application cannot be shortlisted from its current state'; end if;
    update public.company_job_applications set status='shortlisted',updated_at=timezone('utc',now()) where id=p_application_id;
  elsif p_action='offer' then
    if not exists(select 1 from public.company_job_applications a join public.company_vacancies v on v.id=a.vacancy_id join public.companies c on c.id=v.company_id
      where a.id=p_application_id and v.status in ('open','advertised','published','active') and (v.closes_at is null or v.closes_at>now())
        and coalesce(v.positions_filled,0)<coalesce(v.positions_available,1) and c.status='active' and not coalesce(c.is_bankrupt,false))
      then raise exception 'Vacancy is not accepting offers'; end if;
    if v_status not in ('pending','application_submitted','shortlisted') then raise exception 'Application cannot receive an offer from its current state'; end if;
    update public.company_job_applications set status='offer_made',offer_expires_at=timezone('utc',now())+interval '7 days',updated_at=timezone('utc',now()) where id=p_application_id;
  elsif p_action='reject' then
    if v_status in ('hired','declined','withdrawn','rejected','expired') then raise exception 'Application is already closed'; end if;
    update public.company_job_applications set status='rejected',updated_at=timezone('utc',now()) where id=p_application_id;
  else raise exception 'Unknown action %',p_action;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.respond_to_company_offer(p_application_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare v_profile uuid:=public.current_profile_id_safe(); v_app public.company_job_applications; v_vac public.company_vacancies; v_emp_id uuid; v_contract_id uuid;
begin
 if v_profile is null then raise exception 'No active character'; end if;
 select * into v_app from public.company_job_applications where id=p_application_id and applicant_profile_id=v_profile for update;
 if v_app.id is null then raise exception 'Application not found'; end if;
 if v_app.status='hired' and v_app.employment_id is not null then select id into v_contract_id from public.company_employment_contracts where employment_id=v_app.employment_id; return jsonb_build_object('accepted',true,'employment_id',v_app.employment_id,'employment_contract_id',v_contract_id,'replayed',true); end if;
 if v_app.status<>'offer_made' then raise exception 'There is no open offer on this application'; end if;
 if v_app.offer_expires_at is null or v_app.offer_expires_at<=now() then update public.company_job_applications set status='expired',updated_at=timezone('utc',now()) where id=p_application_id; return jsonb_build_object('accepted',false,'status','expired'); end if;
 select * into v_vac from public.company_vacancies where id=v_app.vacancy_id for update;
 if not p_accept then update public.company_job_applications set status='declined',updated_at=timezone('utc',now()) where id=p_application_id; return jsonb_build_object('accepted',false); end if;
 if v_vac.id is null or v_vac.status not in ('open','advertised','published','active') or (v_vac.closes_at is not null and v_vac.closes_at<=now()) then raise exception 'Vacancy is no longer open'; end if;
 -- Serialize hiring across different vacancies at the same company.
 PERFORM 1 FROM public.companies c WHERE c.id=v_vac.company_id AND c.status='active' AND NOT coalesce(c.is_bankrupt,false) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company is not operating'; END IF;
 if exists(select 1 from public.companies c where c.id=v_vac.company_id and c.owner_id=auth.uid()) then raise exception 'You cannot accept a job at your own company'; end if;
 if v_app.offer_terms is null or jsonb_typeof(v_app.offer_terms->'weekly_salary') is distinct from 'number' or (v_app.offer_terms->>'weekly_salary')::numeric<=0 then raise exception 'Invalid offer terms; request a new offer'; end if;
 if coalesce(v_vac.positions_filled,0)>=coalesce(v_vac.positions_available,1) then raise exception 'All positions have already been filled'; end if;
 if exists(select 1 from public.company_employees where company_id=v_vac.company_id and profile_id=v_profile and status in ('active','suspended_unpaid')) then raise exception 'You already work for this company'; end if;
 insert into public.company_employees(company_id,profile_id,role,salary,status,vacancy_id) values(v_vac.company_id,v_profile,coalesce(nullif(v_vac.staff_category,''),lower(replace(coalesce(v_vac.job_title,'staff'),' ','_'))),coalesce((v_app.offer_terms->>'weekly_salary')::numeric,v_vac.weekly_wage,0),'active',v_vac.id) returning id into v_emp_id;
 update public.company_vacancies set positions_filled=coalesce(positions_filled,0)+1,status=case when coalesce(positions_filled,0)+1>=coalesce(positions_available,1) then 'filled' else status end,updated_at=timezone('utc',now()) where id=v_vac.id;
 update public.company_job_applications set status='hired',employment_id=v_emp_id,updated_at=timezone('utc',now()) where id=p_application_id;
 v_contract_id:=public._create_company_employment_contract(v_emp_id,p_application_id);
 return jsonb_build_object('accepted',true,'employment_id',v_emp_id,'employment_contract_id',v_contract_id);
end $function$;

CREATE OR REPLACE FUNCTION public.process_company_employment_payroll(p_week_start date DEFAULT (date_trunc('week'::text, (now() - '7 days'::interval)))::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  contract public.company_employment_contracts;
  payroll_id uuid;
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

  PERFORM pg_advisory_xact_lock(hashtextextended('company-employment-payroll-v1',0));
  for contract in
    select *
    from public.company_employment_contracts
    where status in ('trial', 'active', 'suspended_unpaid', 'disputed')
      and starts_at < p_week_start + 7
      and (ends_at is null or ends_at >= p_week_start)
    order by id
    for update skip locked
  loop
    select coalesce(sum(bonus_due_minor), 0) into bonus_due
    from public.company_employment_task_evidence
    where contract_id = contract.id and payroll_week = p_week_start;
    total_due := contract.weekly_salary_minor + bonus_due;
    payroll_id := null;

    insert into public.company_employment_payroll (
      contract_id, week_start, salary_due_minor, bonus_due_minor,
      total_due_minor, paid_minor, status, failure_reason
    ) values (
      contract.id, p_week_start, contract.weekly_salary_minor, bonus_due,
      total_due, 0, 'unpaid', 'processing'
    ) on conflict (contract_id, week_start) do nothing
    returning id into payroll_id;

    if payroll_id is null then
      skipped_count := skipped_count + 1;
      continue;
    end if;

    begin
      transaction_id := null;
      tax_transaction_id := null;
      if total_due > 0 then
        select headquarters_city_id into company_city_id from public.companies
          where id=contract.company_id;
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
              'week_start',p_week_start,'salary_minor',contract.weekly_salary_minor,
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
      end if;

      update public.company_employment_payroll
      set paid_minor = total_due,
          status = 'paid',
          payment_transaction_id = transaction_id,
          failure_reason = null,
          processed_at = timezone('utc', now())
      where id = payroll_id;

      update public.company_employment_contracts
      set consecutive_unpaid_weeks = 0,
          status = case
            when status = 'suspended_unpaid' then 'active'
            when status = 'trial' and trial_ends_at is not null and trial_ends_at <= timezone('utc', now()) then 'active'
            else status
          end,
          updated_at = timezone('utc', now())
      where id = contract.id;

      update public.company_employees
      set total_earned = coalesce(total_earned, 0) + (total_due::numeric / 100),
          status = 'active',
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
      set consecutive_unpaid_weeks = consecutive_unpaid_weeks + 1,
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
-- Browser clients use the existing authenticated RPCs, not direct employment writes.
REVOKE INSERT, UPDATE, DELETE ON public.company_job_applications, public.company_employees FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.offer_company_vacancy_to_player(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_company_vacancy_to_player(uuid,uuid,text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.process_company_employment_payroll(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_company_employment_payroll(date) TO service_role;
