-- Run against a staging clone after both #4831 repairs; read-only assertions.
DO $test$
BEGIN
 IF EXISTS(SELECT 1 FROM (SELECT DISTINCT country FROM public.cities WHERE country IS NOT NULL AND btrim(country)<>'') c
 LEFT JOIN public.country_economic_profiles cp ON cp.country_name=c.country
 LEFT JOIN public.national_treasury_profiles nt ON nt.country_profile_id=cp.id
 LEFT JOIN public.tax_jurisdictions j ON j.id=cp.default_tax_jurisdiction_id AND j.country_profile_id=cp.id
 WHERE nt.country_profile_id IS NULL OR j.id IS NULL)
 THEN RAISE EXCEPTION 'Missing country, treasury or matching jurisdiction'; END IF;
 IF EXISTS(SELECT 1 FROM public.country_economic_profiles GROUP BY country_name HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Duplicate country profile'; END IF;
 IF EXISTS(SELECT 1 FROM public.tax_jurisdictions WHERE metadata->>'collection_enabled'='false' AND status='active')
 THEN RAISE EXCEPTION 'Staged jurisdiction unexpectedly active'; END IF;
 IF has_table_privilege('authenticated','public.tax_assessments','SELECT')
 OR has_table_privilege('anon','public.tax_entity_registrations','SELECT')
 OR has_function_privilege('authenticated','public.record_work_shift_income_tax_receipt()','EXECUTE')
 THEN RAISE EXCEPTION 'Tax data or privileged trigger is exposed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.work_shift_settlements'::regclass AND tgname='record_work_shift_income_tax_receipt' AND tgenabled<>'D')
 THEN RAISE EXCEPTION 'Work-shift receipt bridge absent'; END IF;
 IF EXISTS(SELECT 1 FROM public.player_income_tax_receipts r
 LEFT JOIN public.work_shift_settlements s ON r.source_key='work-shift:'||s.shift_id
 WHERE r.source_kind='work_shift' AND (s.shift_id IS NULL OR r.profile_id<>s.profile_id
 OR r.gross_minor<>s.gross_earnings::bigint*100 OR r.tax_minor<>s.city_tax::bigint*100 OR r.net_minor<>s.net_earnings::bigint*100))
 THEN RAISE EXCEPTION 'Receipt mismatch'; END IF;
END; $test$;
-- Also run the existing work_shift_atomic_regression_harness.sql on staging and verify one new receipt
-- per completed shift, summary increments once, and no change in existing cash/treasury assertions.
