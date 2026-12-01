-- Run ONLY against a disposable database after applying the new migration.
-- Tests the new posting boundary without altering real company records.
BEGIN;
DO $test$
DECLARE
  c uuid:=gen_random_uuid();
  missing_company uuid:=gen_random_uuid();
  income_source uuid:=gen_random_uuid();
  expense_source uuid:=gen_random_uuid();
  pending_source uuid:=gen_random_uuid();
  missing_source uuid:=gen_random_uuid();
  a public.financial_accounts%ROWTYPE;
  t uuid;
  v_count integer;
  v_balance bigint;
BEGIN
  IF has_function_privilege('authenticated','public.resolve_company_demand(date)','EXECUTE')
    OR has_function_privilege('anon','public.resolve_company_demand(date)','EXECUTE')
    OR has_function_privilege('authenticated','public.process_company_weekly_finances()','EXECUTE')
    OR has_function_privilege('authenticated','public._record_company_scheduled_posting(uuid,text,uuid,bigint)','EXECUTE')
    OR has_table_privilege('authenticated','public.company_scheduled_finance_postings','SELECT')
    OR has_table_privilege('authenticated','public.company_scheduled_finance_postings','INSERT') THEN
    RAISE EXCEPTION 'unexpected browser settlement access';
  END IF;
  a:=public.get_or_create_primary_financial_account('company',c,'Scheduled finance test','USD');
  -- A new credit has exactly two balanced entries and does not mint an opening balance.
  PERFORM public._record_company_scheduled_posting(c,'company_demand',income_source,12500);
  SELECT ledger_transaction_id INTO STRICT t FROM public.company_scheduled_finance_postings
    WHERE source_type='company_demand' AND source_id=income_source AND posting_status='posted';
  SELECT COUNT(*) INTO v_count FROM public.financial_ledger_entries WHERE transaction_id=t;
  IF v_count<>2 OR (SELECT sum(CASE WHEN entry_direction='credit' THEN amount_minor ELSE -amount_minor END)
    FROM public.financial_ledger_entries WHERE transaction_id=t)<>0 THEN
    RAISE EXCEPTION 'unbalanced daily income posting';
  END IF;
  PERFORM public._record_company_scheduled_posting(c,'company_demand',income_source,12500);
  SELECT current_balance_minor INTO STRICT v_balance FROM public.financial_accounts WHERE id=a.id;
  IF v_balance<>12500 THEN RAISE EXCEPTION 'duplicate daily credit: %',v_balance; END IF;
  BEGIN
    PERFORM public._record_company_scheduled_posting(c,'company_demand',income_source,12501);
    RAISE EXCEPTION 'expected conflicting replay to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'company_scheduled_posting_conflict' THEN RAISE; END IF;
  END;
  PERFORM public._record_company_scheduled_posting(c,'company_weekly_cost',expense_source,-5000);
  PERFORM public._record_company_scheduled_posting(c,'company_weekly_cost',expense_source,-5000);
  SELECT current_balance_minor INTO STRICT v_balance FROM public.financial_accounts WHERE id=a.id;
  IF v_balance<>7500 THEN RAISE EXCEPTION 'weekly debit/retry failed: %',v_balance; END IF;
  SELECT ledger_transaction_id INTO STRICT t FROM public.company_scheduled_finance_postings
    WHERE source_type='company_weekly_cost' AND source_id=expense_source AND posting_status='posted';
  IF (SELECT count(*) FROM public.financial_ledger_entries WHERE transaction_id=t)<>2
    OR (SELECT sum(CASE WHEN entry_direction='credit' THEN amount_minor ELSE -amount_minor END)
        FROM public.financial_ledger_entries WHERE transaction_id=t)<>0 THEN
    RAISE EXCEPTION 'unbalanced weekly cost posting';
  END IF;
  PERFORM public._record_company_scheduled_posting(c,'company_weekly_cost',pending_source,-10000);
  IF NOT EXISTS (SELECT 1 FROM public.company_scheduled_finance_postings WHERE source_id=pending_source
    AND posting_status='pending' AND pending_reason='insufficient_ledger_funds' AND ledger_transaction_id IS NULL)
    THEN RAISE EXCEPTION 'unfunded debit not tracked'; END IF;
  PERFORM public._record_company_scheduled_posting(missing_company,'company_demand',missing_source,1000);
  IF EXISTS(SELECT 1 FROM public.financial_accounts WHERE owner_type='company' AND owner_id=missing_company)
    OR NOT EXISTS (SELECT 1 FROM public.company_scheduled_finance_postings WHERE source_id=missing_source
      AND posting_status='pending' AND pending_reason='missing_primary_account')
    THEN RAISE EXCEPTION 'missing account handling created unapproved capital'; END IF;
  IF (SELECT current_balance_minor FROM public.financial_accounts WHERE id=a.id)<>7500
    THEN RAISE EXCEPTION 'pending debit changed balance'; END IF;
END;
$test$;
ROLLBACK;
