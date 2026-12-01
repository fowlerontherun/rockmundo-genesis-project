# Permanent recruitment and payroll readiness — 1 December 2026

## Verified live state
- PR #4893 merged, but shift lifecycle function changes are not live. Scheduled ledger posting table and tax refund receipt table are also still absent. No refund cash movement was made.
- 11 companies have zero permanent employees, zero contracts, zero payroll records, zero job applications, and zero recorded NPC staff.
- 12 vacancies: two draft, ten open, one of the open records expired on 3 August. Nine actual live vacancies advertise $8,540 per week in aggregate salary. Existing base company overhead totals $47,500/week.
- No direct active cron invocation of process_company_employment_payroll found; repository search did not identify an edge caller. External scheduling remains unverified.
- Direct application writes are allowed by legacy RLS; employee owners can directly insert/update/delete employee rows. The supported frontend flows use RPCs. This undermines application and offer authority, contract evidence and employee financial records.
- Expired offers set status then raise (the update rolls back). Acceptance didn't validate vacancy status or closing date; direct offers didn't check closing date. The player UI showed the current vacancy salary instead of the immutable offer salary.
- Payroll accepts the current incomplete week, and event keys are not contract-specific. Payroll currently charges the contract salary plus verified shift bonus through the unified ledger and withholds personal income tax. Weekly legacy overhead processing separately deducts employee salaries without paying the employee. Enabling both is unsafe.
- Salary reserve funding currently moves money into a system account; the payroll function does not consume that reserve. It also does not mirror gross company cost in the legacy balance/transactions. Unpaid payroll rows block subsequent same-week attempts, partial weeks are charged full salary, ended contracts need review, and a missing primary ledger can become a zero-balance account. Those are release blockers.
- NPC count is zero even in operating businesses; the existing staff multiplier allows full base output with no staff. No defensible NPC wage rate or baseline staffing requirement exists in the audited data. Do not invent employees or retroactively charge staffing fees.

## Proposed changes
Manual production-repair SQL (not run) makes application/employee writes RPC-only; restricts direct offers; validates operating status, vacancy closing, offer terms and duplicate hiring; serializes company acceptance; persists expired offer status; rejects current/future payroll weeks; serializes payroll runs and makes contract event keys unique. The UI filters expired/full vacancies, displays offered salary, shows accurate offer responses, and surfaces failed staffing reads. This is not a payroll cutover.

## Required cutover sequence
1. Validate and deploy recruitment guard changes with authenticated owner, employee and nonparty tests; review all client paths and generated permissions before revoking table writes. Verify offer snapshot, vacancy status, capacity, eligibility and term boundaries.
2. Define one payroll authority. Remove permanent salary deductions from weekly overhead only when contract payroll can settle and mirror each gross wage exactly once; keep NPC and fixed overhead separate. Legacy employees without contracts must be reconciled, not silently abandoned.
3. Settle or release reserves correctly, support unpaid retry and termination/partial-week policy, ensure tax and company/player balances are posted together. Validate under concurrency and with real fixtures on disposable database.
4. Schedule last completed UTC week only, after verified task capture and before reporting. Monitor payment receipts, unpaid records and missing account cases. Do not enable scheduler before these checks.
5. Decide staffing model and role-based NPC wage/coverage rules before charging players; avoid counting staffing costs twice if included in base overhead.

No live schema or balance changes made. Readiness query ran successfully; production-repair proposal and frontend tests are not executed. Supabase CLI/psql unavailable in local container, so a manual repair file is used rather than claiming a generated migration. Full finance CI and prior migration deployment remain unresolved.
