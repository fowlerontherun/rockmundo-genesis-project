-- Read-only evidence for the verified historical percentage-unit defect.
-- These are candidate refunds, not an approved settlement or replay.
WITH affected AS (
  SELECT d.id,d.company_id,d.resolved_for,d.revenue,d.sales_tax_rate,
         d.tax_amount AS charged,
         round(d.revenue*d.sales_tax_rate/100.0,2) AS expected
  FROM public.company_demand_log d
  WHERE d.sales_tax_rate IN (5,8) AND d.combined_tax_rate=0.95
)
SELECT c.name,a.company_id,count(*) AS affected_days,
       min(a.resolved_for) AS first_day,max(a.resolved_for) AS last_day,
       sum(a.revenue) AS gross_sales,sum(a.charged) AS tax_charged,
       sum(a.expected) AS expected_tax,sum(a.charged-a.expected) AS candidate_refund
FROM affected a JOIN public.companies c ON c.id=a.company_id
GROUP BY c.name,a.company_id ORDER BY candidate_refund DESC;
-- Verify corresponding company transactions, city payment receipts and treasury
-- ledger movements before refunding. Treasury uses rounded whole dollars, whereas
-- company tax is calculated to cents. Do not blindly debit city balances.
