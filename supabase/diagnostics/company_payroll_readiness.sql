-- Read-only company payroll readiness; no scheduler or cash changes.
select (select count(*) from public.company_employees where status='active') active_employees,
 (select count(*) from public.company_employment_contracts where status in ('active','trial','suspended_unpaid','disputed')) live_contracts,
 (select count(*) from public.company_job_applications) applications,
 (select count(*) from public.company_vacancies where status='open' and (closes_at is null or closes_at>now()) and positions_filled<positions_available) live_vacancies,
 (select count(*) from public.company_employment_payroll) payroll_records,
 (select count(*) from cron.job where active and command ilike '%process_company_employment_payroll%') direct_active_payroll_jobs,
 (select sum(weekly_operating_costs) from public.companies where status='active') base_overhead,
 (select sum(npc_staff_count) from public.companies where status='active') recorded_npcs,
 (select count(*) from public.company_employment_contracts where reserve_status='funded') funded_contracts;
