-- Run after installing the two payroll authority repair scripts in a disposable DB.
DO $test$
BEGIN
 IF public.company_salary_for_week_minor(70000,'2026-11-23 00:00+00',NULL,'2026-11-23')<>70000
 OR public.company_salary_for_week_minor(70000,'2026-11-26 12:00+00',NULL,'2026-11-23')<>35000
 OR public.company_salary_for_week_minor(70000,'2026-11-22 00:00+00','2026-11-25 00:00+00','2026-11-23')<>20000
 OR public.company_salary_for_week_minor(70000,'2026-11-30 00:00+00',NULL,'2026-11-23')<>0
 OR public.company_salary_for_week_minor(70000,'2026-11-23 00:00+00',NULL,'2026-11-24') IS NOT NULL
 THEN RAISE EXCEPTION 'Salary overlap calculation failed'; END IF;
 IF has_function_privilege('authenticated','public.process_company_employment_payroll(date)','EXECUTE')
 OR has_function_privilege('anon','public.process_company_employment_payroll(date)','EXECUTE')
 OR position('overhead_only' in pg_get_functiondef('public.process_company_weekly_finances()'::regprocedure))=0
 THEN RAISE EXCEPTION 'Payroll or overhead authority gate failed'; END IF;
END;
$test$;
