# Scheduled company finance and sales-tax repair

Live read-only audit, 1 December 2026:
- 11 companies, 8 primary ledger accounts with balance mismatches and 3 absent accounts. Absolute gap across the 8 existing accounts: $2,263,157.45.
- Daily demand job last succeeded 1 Dec 02:15 UTC; weekly finance job last succeeded 30 Nov 04:00 UTC.
- 593 demand records, all matched to legacy company transaction mirrors; $781,648 gross sales, $225,844.80 net sales, $555,803.20 tax.
- 137 weekly settlement rows; $591,000 in billed overhead, zero company employee wages, zero unpaid. 121 corresponding legacy expense transactions total $591,000.
- City law rates are percentage points, constrained to 0–15. The existing demand function interprets them as fractions and caps them at 0.95. 463 historical days with London/Portsmouth rates of 8 and 5 were charged $555,803.20 on $585,056 gross sales. Correct calculation: $46,748.80; candidate overcharge $509,054.40. Last seven days: $79,128 overcharged. This excludes other potential historical errors.
- Current scheduled functions directly update legacy company balances, not the unified ledger.

## Forward-only proposal
Apply identical new settlement deltas to existing company ledger and legacy balance, without resetting the existing discrepancy. Record missing/inactive/insufficient ledger account cases explicitly as pending (legacy operations continue; pending is not an automatic replay instruction). Lock both scheduled jobs, skip settled days/weeks, link new weekly costs to receipts, use city tax percentage conversion and the law effective at noon UTC on the trading date. Keep cron schedules and privileges. Existing days will no longer be recalculated through the normal daily job.

## Release requirements
Run the included harness on a disposable database and test the real daily and weekly functions with fixtures, including concurrent runs, source dates, tax rounding, reserved balances, and all missing-account cases. The production migration was not applied. The existing generic finance_transfer helper selects a system account and should be reviewed for consistent system-account selection and lock ordering. Existing city treasury entries are whole-dollar-rounded; candidate refunds must be matched to city receipts and treasury entries before approved correction. No historic data replay, opening balance creation, payroll payout, or automatic refund is included. The scheduled weekly cost currently includes staff salary costs but does not prove employee payout. That requires its own reconciliation.
