# Linked label and company finance audit — 2026-12-01

## Live evidence (read-only)
Fowler Records is the only linked label in the audited database. labels.balance = 90,892,561; companies.balance = 11,004,552.82; primary company financial account = 10,993,538. The label uses a bigint balance (whole dollars), while financial transactions use numeric and the central ledger uses minor units.
- label_financial_transactions: 7,750 revenue rows worth 93,473,250.60; 27 expense rows worth 3,017,193.00; 64 marketing rows worth 548,571.52; 59 overhead rows worth 47,943.40.
- label_transactions: 3 deposits worth 61,000,000 and 20 upgrades worth -13,830,000.
- company_transactions for linked company: 67 revenue rows worth 36,576; 16 operating expenses worth 128,000; 24 wage expenses worth 4,023.18; 3 investments worth 11,100,000.
- Label cash_reserves, operating_budget, total_revenue_lifetime and total_expenses_lifetime all read zero, despite substantial posted activity. They are not authoritative balance or lifetime totals.
- A naive sum of the two label journals gives 137,029,542.68 net movement, which differs from the recorded label balance by 46,136,981.68 even before identifying opening balance and overlapping transactions. This is NOT a proposed correction.
- get_label_management_stats already aggregates the complete label financial journal. Its reported P&L excludes capital, owner transfers and upgrades in the separate label transaction journal. It does not include the linked company.
- link_label_to_company sets the relationship only. It does not consolidate money.
- transfer_label_owner_funds atomically updates profile cash, label balance and legacy label transaction history; it does not update company balance or company ledger.
- process_label_daily_finance and post_label_financial_transaction update label balance and label financial journal; neither writes company financial accounts.
- Some legacy label flows still permit browser financial writes. RLS permits owners to manage label financial transactions and update labels. The posting RPC is service-role-only, but full removal of direct client permissions requires migrating creation, upgrades and all other writers first.
- Report limits and shared cache keys previously made identical lifetime totals differ between label pages; the artist report was also limited by the API's default row cap. Positive stored costs displayed as income in recent activity.

## Patch
Use the existing database aggregate for lifetime headline figures; page detailed history with deterministic ordering; use explicit transaction types for P&L/direction; distinguish recent feed limits in query keys; use the existing atomic owner transfer RPC in both dialogs with whole-dollar validation; refresh all affected label screens.

## Remaining gates
Reconstruct beginning balances and each release payout, deposit, upgrade, payroll, advertising and company transfer with receipts and deduplication. Trace release/streaming settlement to label balance, including rounding and historical changes; investigate zero lifetime counters and unjournalled events. Do not add label and company balances or overwrite either. After evidence review, choose a canonical company account with an approved, auditable cutover and migrate all writers together. Add server-side amount/authorization/idempotency validation and remove legacy browser financial write permissions only after compatible replacement workflows exist. No production rows were changed.
