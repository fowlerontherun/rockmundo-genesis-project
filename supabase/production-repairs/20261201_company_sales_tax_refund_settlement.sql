-- ONE-OFF historical correction, NOT an automatic migration or scheduled job.
-- Default preview does not change persistent data. rollback_test executes the
-- correction inside a subtransaction and forces rollback after assertions.
-- Only after explicit approval and after the reporting PR is deployed, change
-- v_mode to 'apply'. Never change the expected manifest to bypass a failure.
DO $settlement$
DECLARE
  v_mode text := 'preview';
  v_expected_hash constant text := '071e4f5d0a07e8a91ecd8809324885f0';
  v_expected_count constant integer := 463;
  v_expected_refund constant numeric := 509054.40;
  v_expected_treasury constant bigint := 509089;
  v_hash text;
  v_count integer;
  v_refund numeric;
  v_treasury bigint;
  v_bad integer;
  v_existing integer;
  v_rows integer;
BEGIN
  IF v_mode NOT IN ('preview','rollback_test','apply') THEN
    RAISE EXCEPTION 'Unknown settlement mode';
  END IF;
  PERFORM set_config('lock_timeout','2s',true);
  PERFORM pg_advisory_xact_lock(hashtextextended('company-scheduled-finance-v1',0));
  -- Serialize historical source writes and prevent another refund batch.
  LOCK TABLE public.company_demand_log, public.company_city_tax_payments,
    public.company_transactions, public.city_treasury_ledger IN SHARE ROW EXCLUSIVE MODE;

  CREATE TEMP TABLE tax_refund_manifest ON COMMIT DROP AS
  SELECT d.id AS demand_id,d.company_id,p.id AS tax_receipt_id,p.city_id,
         d.resolved_for,d.created_at AS original_created_at,
         d.tax_amount AS original_tax,
         round(d.revenue*d.sales_tax_rate/100.0,2) AS corrected_tax,
         d.tax_amount-round(d.revenue*d.sales_tax_rate/100.0,2) AS refund,
         (round(d.tax_amount)-round(round(d.revenue*d.sales_tax_rate/100.0,2)))::bigint AS treasury_reversal
  FROM public.company_demand_log d
  JOIN public.company_city_tax_payments p ON p.company_id=d.company_id
    AND p.period_start=d.resolved_for AND p.period_end=d.resolved_for
    AND p.amount=d.tax_amount AND p.tax_rate=d.combined_tax_rate
  WHERE d.sales_tax_rate IN (5,8) AND d.combined_tax_rate=0.95;

  SELECT md5(string_agg(demand_id::text||':'||company_id::text||':'||tax_receipt_id::text||':'||
      city_id::text||':'||original_tax::text||':'||corrected_tax::text,'|' ORDER BY demand_id)),
    count(*),sum(refund),sum(treasury_reversal)
    INTO v_hash,v_count,v_refund,v_treasury FROM pg_temp.tax_refund_manifest;
  IF v_hash IS DISTINCT FROM v_expected_hash OR v_count<>v_expected_count
    OR v_refund IS DISTINCT FROM v_expected_refund OR v_treasury IS DISTINCT FROM v_expected_treasury
    OR (SELECT count(DISTINCT demand_id) FROM pg_temp.tax_refund_manifest)<>v_expected_count
    OR (SELECT count(DISTINCT tax_receipt_id) FROM pg_temp.tax_refund_manifest)<>v_expected_count
    OR (SELECT count(*) FROM public.company_demand_log WHERE sales_tax_rate IN (5,8) AND combined_tax_rate=0.95)<>v_expected_count
    OR EXISTS (SELECT 1 FROM pg_temp.tax_refund_manifest WHERE refund<=0 OR treasury_reversal<=0)
    THEN RAISE EXCEPTION 'Refund manifest changed: count %, hash %, refund %, treasury %',v_count,v_hash,v_refund,v_treasury;
  END IF;

  -- A fully completed batch is a no-op. Partial or inconsistent receipt sets fail closed.
  IF to_regclass('public.company_sales_tax_refund_receipts') IS NOT NULL THEN
    SELECT count(*) INTO v_existing FROM public.company_sales_tax_refund_receipts;
    IF v_existing=v_expected_count AND NOT EXISTS (
      SELECT 1 FROM pg_temp.tax_refund_manifest m
      LEFT JOIN public.company_sales_tax_refund_receipts r USING(demand_id)
      WHERE r.demand_id IS NULL OR r.manifest_hash<>v_expected_hash
        OR r.company_id<>m.company_id OR r.tax_receipt_id<>m.tax_receipt_id OR r.city_id<>m.city_id
        OR r.refund<>m.refund OR r.treasury_reversal<>m.treasury_reversal
        OR NOT EXISTS (SELECT 1 FROM public.company_transactions x WHERE x.id=r.company_transaction_id
          AND x.company_id=m.company_id AND x.amount=m.refund AND x.category='tax_refund'
          AND x.transaction_type='transfer_in' AND x.related_entity_id=m.demand_id
          AND x.related_entity_type='company_sales_tax_refund')
        OR NOT EXISTS (SELECT 1 FROM public.city_treasury_ledger l WHERE l.id=r.treasury_ledger_id
          AND l.city_id=m.city_id AND l.amount=-m.treasury_reversal AND l.reference_id=m.demand_id
          AND l.type='tax_refund')
    ) THEN RAISE NOTICE 'Verified complete refund batch already recorded; no-op'; RETURN; END IF;
    IF v_existing<>0 THEN RAISE EXCEPTION 'Partial or inconsistent refund receipt set'; END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.company_transactions x WHERE x.related_entity_type='company_sales_tax_refund'
      OR x.description ILIKE '%sales tax%refund%')
    OR EXISTS (SELECT 1 FROM public.city_treasury_ledger l WHERE l.type='tax_refund' AND l.reference_id IN (SELECT demand_id FROM pg_temp.tax_refund_manifest))
    THEN RAISE EXCEPTION 'Existing refund entries require reconciliation'; END IF;

  -- Exactly one historical receipt and legacy income mirror per original day.
  IF EXISTS (
    SELECT 1 FROM pg_temp.tax_refund_manifest m JOIN public.company_demand_log d ON d.id=m.demand_id
    WHERE (SELECT count(*) FROM public.company_city_tax_payments p
        WHERE p.company_id=m.company_id AND p.period_start=m.resolved_for AND p.period_end=m.resolved_for)<>1
      OR (SELECT count(*) FROM public.company_transactions x WHERE x.company_id=m.company_id
          AND x.related_entity_type='company_demand' AND x.related_entity_id=m.demand_id)<>1
      OR NOT EXISTS (SELECT 1 FROM public.company_transactions x WHERE x.company_id=m.company_id
          AND x.related_entity_type='company_demand' AND x.related_entity_id=m.demand_id
          AND x.transaction_type='income' AND x.category='revenue' AND x.amount=d.net_revenue)
      OR d.net_revenue IS DISTINCT FROM d.revenue-d.tax_amount
      OR EXISTS (SELECT 1 FROM public.financial_transactions f WHERE f.related_entity_id IN (m.demand_id,m.tax_receipt_id))
  ) THEN RAISE EXCEPTION 'Original source evidence changed or unified-ledger entry found'; END IF;

  WITH expected AS (
    SELECT city_id,(original_created_at AT TIME ZONE 'UTC')::date AS settlement_date,
      round(original_tax)::bigint AS amount,count(*) AS n
    FROM pg_temp.tax_refund_manifest GROUP BY 1,2,3
  ), actual AS (
    SELECT city_id,(created_at AT TIME ZONE 'UTC')::date AS settlement_date,amount::bigint AS amount,count(*) AS n
    FROM public.city_treasury_ledger WHERE type='tax' AND description='Sales tax @ 95.00%'
      AND city_id IN (SELECT city_id FROM pg_temp.tax_refund_manifest)
    GROUP BY 1,2,3
  )
  SELECT count(*) INTO v_bad FROM expected e FULL JOIN actual a USING(city_id,settlement_date,amount)
    WHERE e.n IS DISTINCT FROM a.n;
  IF v_bad<>0 THEN RAISE EXCEPTION 'Treasury group mismatch: %',v_bad; END IF;

  -- Lock only affected company/treasury rows and snapshot their balances.
  PERFORM c.id FROM public.companies c WHERE c.id IN (SELECT company_id FROM pg_temp.tax_refund_manifest) ORDER BY c.id FOR UPDATE;
  PERFORM t.id FROM public.city_treasury t WHERE t.city_id IN (SELECT city_id FROM pg_temp.tax_refund_manifest) ORDER BY t.city_id FOR UPDATE;
  CREATE TEMP TABLE tax_refund_company_totals ON COMMIT DROP AS
  SELECT m.company_id,sum(m.refund) AS refund,c.balance AS before_balance
    FROM pg_temp.tax_refund_manifest m JOIN public.companies c ON c.id=m.company_id
    GROUP BY m.company_id,c.balance;
  CREATE TEMP TABLE tax_refund_city_totals ON COMMIT DROP AS
  SELECT m.city_id,sum(m.treasury_reversal)::bigint AS debit,t.balance AS before_balance,
    t.total_tax_collected AS before_tax,t.pending_commitments
    FROM pg_temp.tax_refund_manifest m JOIN public.city_treasury t ON t.city_id=m.city_id
    GROUP BY m.city_id,t.balance,t.total_tax_collected,t.pending_commitments;
  IF (SELECT count(*) FROM pg_temp.tax_refund_company_totals)<>10
    OR (SELECT count(*) FROM pg_temp.tax_refund_city_totals)<>2
    OR (SELECT sum(refund) FROM pg_temp.tax_refund_company_totals) IS DISTINCT FROM v_expected_refund
    OR (SELECT sum(debit) FROM pg_temp.tax_refund_city_totals) IS DISTINCT FROM v_expected_treasury::numeric
    OR EXISTS (SELECT 1 FROM pg_temp.tax_refund_company_totals WHERE before_balance IS NULL)
    OR EXISTS (SELECT 1 FROM pg_temp.tax_refund_city_totals WHERE before_balance IS NULL OR before_tax IS NULL
      OR before_balance-coalesce(pending_commitments,0)<debit OR before_tax<debit)
    THEN RAISE EXCEPTION 'Missing company/treasury or insufficient uncommitted funds'; END IF;

  IF v_mode='preview' THEN
    RAISE NOTICE 'Validated % refunds totalling %; rounded treasury debit %; no persistent writes',v_count,v_refund,v_treasury;
    RETURN;
  END IF;

  BEGIN
    CREATE TABLE IF NOT EXISTS public.company_sales_tax_refund_receipts (
      demand_id uuid PRIMARY KEY,
      tax_receipt_id uuid NOT NULL UNIQUE,
      company_id uuid NOT NULL,
      city_id uuid NOT NULL,
      resolved_for date NOT NULL,
      original_tax numeric NOT NULL,
      corrected_tax numeric NOT NULL,
      refund numeric NOT NULL CHECK (refund>0 AND refund=original_tax-corrected_tax),
      treasury_reversal bigint NOT NULL CHECK (treasury_reversal>0),
      rounding_difference numeric GENERATED ALWAYS AS (treasury_reversal-refund) STORED,
      manifest_hash text NOT NULL,
      company_transaction_id uuid NOT NULL UNIQUE REFERENCES public.company_transactions(id),
      treasury_ledger_id uuid NOT NULL UNIQUE REFERENCES public.city_treasury_ledger(id),
      unified_ledger_status text NOT NULL DEFAULT 'legacy_reconciliation_required'
        CHECK(unified_ledger_status IN ('legacy_reconciliation_required','reconciled')),
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE public.company_sales_tax_refund_receipts ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.company_sales_tax_refund_receipts FROM PUBLIC, anon, authenticated;
    GRANT SELECT ON public.company_sales_tax_refund_receipts TO service_role;

    -- The original settlement only moved LEGACY cash. Do not debit unrelated
    -- city travel-tax ledger money or credit the unified ledger a second time.
    WITH company_entries AS (
      INSERT INTO public.company_transactions(company_id,transaction_type,category,amount,description,related_entity_type,related_entity_id)
      SELECT company_id,'transfer_in','tax_refund',refund,'Historical storefront sales tax refund','company_sales_tax_refund',demand_id
      FROM pg_temp.tax_refund_manifest RETURNING id,related_entity_id
    ), city_entries AS (
      INSERT INTO public.city_treasury_ledger(city_id,type,amount,description,reference_id)
      SELECT city_id,'tax_refund',-treasury_reversal,'Historical storefront sales tax refund (whole-dollar reversal)',demand_id
      FROM pg_temp.tax_refund_manifest RETURNING id,reference_id
    )
    INSERT INTO public.company_sales_tax_refund_receipts(demand_id,tax_receipt_id,company_id,city_id,resolved_for,original_tax,corrected_tax,refund,treasury_reversal,manifest_hash,company_transaction_id,treasury_ledger_id)
    SELECT m.demand_id,m.tax_receipt_id,m.company_id,m.city_id,m.resolved_for,m.original_tax,m.corrected_tax,m.refund,m.treasury_reversal,v_expected_hash,x.id,y.id
    FROM pg_temp.tax_refund_manifest m JOIN company_entries x ON x.related_entity_id=m.demand_id JOIN city_entries y ON y.reference_id=m.demand_id;
    GET DIAGNOSTICS v_rows=ROW_COUNT;
    IF v_rows<>v_expected_count THEN RAISE EXCEPTION 'Unexpected refund receipt count %',v_rows; END IF;

    UPDATE public.companies c SET balance=c.balance+m.refund,updated_at=now(),
      negative_balance_since=CASE WHEN c.balance+m.refund>=0 THEN NULL ELSE c.negative_balance_since END
      FROM pg_temp.tax_refund_company_totals m WHERE c.id=m.company_id;
    GET DIAGNOSTICS v_rows=ROW_COUNT;
    IF v_rows<>10 THEN RAISE EXCEPTION 'Unexpected company count %',v_rows; END IF;
    UPDATE public.city_treasury t SET balance=t.balance-m.debit,total_tax_collected=t.total_tax_collected-m.debit,updated_at=now()
      FROM pg_temp.tax_refund_city_totals m WHERE t.city_id=m.city_id;
    GET DIAGNOSTICS v_rows=ROW_COUNT;
    IF v_rows<>2 THEN RAISE EXCEPTION 'Unexpected treasury count %',v_rows; END IF;

    IF EXISTS (SELECT 1 FROM pg_temp.tax_refund_company_totals m JOIN public.companies c ON c.id=m.company_id
      WHERE c.balance IS DISTINCT FROM m.before_balance+m.refund)
      OR EXISTS (SELECT 1 FROM pg_temp.tax_refund_city_totals m JOIN public.city_treasury t ON t.city_id=m.city_id
      WHERE t.balance IS DISTINCT FROM m.before_balance-m.debit OR t.total_tax_collected IS DISTINCT FROM m.before_tax-m.debit)
      OR (SELECT sum(refund) FROM public.company_sales_tax_refund_receipts) IS DISTINCT FROM v_expected_refund
      OR (SELECT sum(treasury_reversal) FROM public.company_sales_tax_refund_receipts) IS DISTINCT FROM v_expected_treasury::numeric
      THEN RAISE EXCEPTION 'Settlement postconditions failed'; END IF;

    IF v_mode='rollback_test' THEN
      RAISE EXCEPTION USING ERRCODE='RM001',MESSAGE='refund rollback test passed';
    END IF;
    RAISE NOTICE 'Refund applied: % rows, % company credits, % treasury reversals',v_count,v_refund,v_treasury;
  EXCEPTION WHEN SQLSTATE 'RM001' THEN
    IF v_mode<>'rollback_test' OR SQLERRM<>'refund rollback test passed' THEN RAISE; END IF;
    RAISE NOTICE 'All settlement assertions passed; persistent changes rolled back';
  END;
END;
$settlement$;
