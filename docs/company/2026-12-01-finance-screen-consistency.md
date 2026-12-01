# Company finance screen consistency — 2026-12-01

Follow-up to #4811 and #4812. Read-only production audit. No money, ownership, tax or payroll records were changed.

## Display contract
- Company cash on the company cards, detail page, finance dialog and business overview is the recorded companies.balance, shown in game dollars (USD), to two decimals. It is not yet a reconciled bank balance. The overview sums owned active/non-dissolved companies, not personal funds or linked-label balances.
- Company operating income = posted company_transactions income excluding tax, with magnitude normalised for mixed legacy signs. Operating costs = posted expense and salary entries excluding corporate tax; wages are broken out in analytics. Trading revenue has already had storefront sales tax deducted. Corporate taxes and owner funding/withdrawals are separate from operating profit.
- Use the same thirty UTC dates (today plus the preceding 29) for 30-day reports. The analytics seven-day KPI is deliberately a different, labelled reporting period. Gross storefront revenue and historical weekly settlement snapshots are labelled separately.
- Group cards refresh after company deposits, withdrawals, transfers, tax payments, creation, closure and expense deductions that use the shared invalidation keys. Do not add linked label balance to company cash.
- Linked label management continues to display its separately recorded label balance, alongside its associated company balance, with a reconciliation warning where unequal. The underlying label spending rules were not changed.

## Verified discrepancies
- 11 companies: 8 existing primary finance accounts disagree with the recorded company balance; 3 missing accounts.
- Shock Fest recorded 11,007,226.24 vs ledger 9,990,652.00; Fowler LTD recorded 79,993,062.10 vs ledger 79,004,854.00; Fowler Live - Pompey recorded 6,372,984.75 vs ledger 6,473,251.00; Fowler Records recorded 11,004,552.82 vs ledger 10,993,538.00.
- One linked label has its own balance of 90,892,561.00 vs associated company balance of 11,004,552.82. Difference 79,888,008.18. This may contain different revenue histories and must not be blindly transferred or summed.
- In the last 30 rolling days at audit, 289 legacy revenue records totalled 17,374.40, while operations expenses were recorded with positive signs (211,500) and tax expenses negative (-2,559.28). Owner investments totalled 4.5m and must not appear as trading revenue.

## Remaining release gates
- #4812: reconstruct balances against transaction receipts, then migrate daily revenue and weekly settlement to the unified ledger. Do not set either balance to the other just to conceal the discrepancy.
- Trace label releases, royalties, marketing costs, label funding, staffing and linked company transactions to identify duplicated and unposted events; determine which balance should be spendable before changing label money flows.
- Audit specialist venue, security, logistics, rehearsal, recording-studio and festival finance pages and their legacy tables. This patch does not assert that every specialist flow is reconciled.
- Test against a staging copy, including transfers and post-mutation cross-screen totals, and verify the full CI gate before merging.
