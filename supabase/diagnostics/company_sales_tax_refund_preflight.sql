-- Read-only preflight for historical refunds. No balances are modified.
-- The original demand created_at, not mutable receipt paid_at, identifies
-- the UTC settlement group. Legacy treasury entries have no reference_id.
WITH affected AS (
  SELECT d.*,round(d.revenue*d.sales_tax_rate/100.0,2) AS corrected_tax
  FROM public.company_demand_log d
  WHERE d.sales_tax_rate IN (5,8) AND d.combined_tax_rate=0.95
), matched AS (
  SELECT a.*,r.receipt_count,r.match_count,r.city_id,
         t.mirror_count,t.mirror_matches,
         a.tax_amount-a.corrected_tax AS company_refund,
         round(a.tax_amount)-round(a.corrected_tax) AS treasury_debit
  FROM affected a
  CROSS JOIN LATERAL (
    SELECT count(*) AS receipt_count,
      count(*) FILTER (WHERE p.amount=a.tax_amount AND p.tax_rate=a.combined_tax_rate) AS match_count,
      (array_agg(p.city_id ORDER BY p.id))[1] AS city_id
    FROM public.company_city_tax_payments p
    WHERE p.company_id=a.company_id AND p.period_start=a.resolved_for AND p.period_end=a.resolved_for
  ) r
  CROSS JOIN LATERAL (
    SELECT count(*) AS mirror_count,
      count(*) FILTER (WHERE x.amount=a.net_revenue AND x.transaction_type='income' AND x.category='revenue') AS mirror_matches
    FROM public.company_transactions x
    WHERE x.company_id=a.company_id AND x.related_entity_type='company_demand' AND x.related_entity_id=a.id
  ) t
), expected AS (
  SELECT city_id,(created_at AT TIME ZONE 'UTC')::date AS settlement_date,
         round(tax_amount)::bigint AS amount,count(*) AS n
  FROM matched GROUP BY 1,2,3
), actual AS (
  SELECT city_id,(created_at AT TIME ZONE 'UTC')::date AS settlement_date,
         amount::bigint AS amount,count(*) AS n
  FROM public.city_treasury_ledger
  WHERE description='Sales tax @ 95.00%' AND type='tax'
    AND city_id IN (SELECT city_id FROM matched)
  GROUP BY 1,2,3
), groups AS (
  SELECT count(*) FILTER(WHERE e.n IS DISTINCT FROM a.n) AS mismatched_groups,
         count(*) AS group_count
  FROM expected e FULL JOIN actual a USING(city_id,settlement_date,amount)
), by_city AS (
  SELECT city_id,count(*) AS affected_rows,
    count(*) FILTER(WHERE receipt_count<>1 OR match_count<>1) AS receipt_errors,
    count(*) FILTER(WHERE mirror_count<>1 OR mirror_matches<>1) AS mirror_errors,
    sum(company_refund) AS company_refund,sum(treasury_debit) AS treasury_debit
  FROM matched GROUP BY city_id
)
SELECT c.name,b.*,g.mismatched_groups,g.group_count,
       b.treasury_debit-b.company_refund AS rounding_difference,
       tr.balance AS current_treasury_balance,
       tr.balance-coalesce(tr.pending_commitments,0)-b.treasury_debit AS uncommitted_balance_after,
       tr.total_tax_collected-b.treasury_debit AS tax_collected_after,
       CASE WHEN b.receipt_errors=0 AND b.mirror_errors=0 AND g.mismatched_groups=0
          AND tr.balance-coalesce(tr.pending_commitments,0)>=b.treasury_debit
          AND tr.total_tax_collected>=b.treasury_debit
       THEN 'evidence_ready_for_review' ELSE 'blocked' END AS review_state
FROM by_city b CROSS JOIN groups g
LEFT JOIN public.cities c ON c.id=b.city_id
LEFT JOIN public.city_treasury tr ON tr.city_id=b.city_id
ORDER BY c.name;
