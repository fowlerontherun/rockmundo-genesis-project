# Company staffing and shift lifecycle audit — 2026-12-01

## Live read-only findings
- 11 companies; zero permanent company_employees and zero company_employment_contracts.
- 12 vacancies (10 open, 2 draft), 12 total positions, none filled.
- 1,232 shift rows: 33 open, 3 completed, 1,196 expired.
- 462 claims: 198 completed ($33,068.06 paid), 264 still claimed after their shift end and expiry ($43,176.63 nominal potential wages, NOT verified debts).
- 93 completed claims were paid before the scheduled end ($15,936.65), including 40 before the scheduled start. 391 claims were made after the shift started. Existing behavior allowed this; these are discrepancies, not evidence of player abuse.
- All 198 completed claims have matching legacy company expense transactions; no claim has a source-linked unified ledger transaction.
- The existing complete_company_shift RPC does not enforce scheduled start/end or expiry. It also updates a claim to unpaid then raises an exception, rolling back that update.
- The existing claim RPC accepts claims after the start time. Direct claim insert/update RLS policies allow bypassing the RPC validation.
- generate_company_shifts is browser-executable and counts already-started open shifts as available. No direct pg_cron job or database function caller of process_company_employment_payroll was found; edge-function and external scheduling still need verification.

## Proposed fix
The new migration restricts claim mutations to the authorized server RPCs, guards shift start/end and expiry, returns an explicit unpaid response rather than rolling back, supports retry for an on-time unpaid attempt, makes completed retries a no-op, and waits for all filled claims to complete before setting a shift completed. Shift generation becomes service-only and serializes concurrent runs. Both player screens use the same schedule rules, refresh finance caches after settlement, and distinguish waiting, payable, unpaid, completed and historical claims needing review. Old claims remain in storage and visible in the marketplace. No historical claims were paid, cancelled, deleted or clawed back.

## Deployment gates
Migration and new UI tests have not been executed in a disposable database/full project runner in this session. Test both current UI and RPC versions together, including real authorized users, concurrent claims, partial shifts, no funds, unpaid retries, stale and malformed schedules, and the employment evidence trigger. Owner-created shifts currently remain writable by their owners; immutable wage/schedule terms after a claim, financial ledger cutover for wage settlement and permanent-contract payroll scheduling require follow-up. The existing weekly finance migration also remains undeployed; do not assume it has repaired wage accounting. Review historical claims individually before any payout or expiry cleanup.
