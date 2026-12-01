# Company payroll authority separation — 1 December 2026

## Verified production baseline
PR #4897 is merged. No live employees, employment contracts or employment payroll records. No direct active payroll cron. All 137 historical weekly finance records have zero recorded staff wage costs. Therefore there is no verified historical duplicate salary deduction to reverse. The weekly job nevertheless has a latent double-charge path. #4880 scheduled ledger migration is not installed in production.

## Proposed repair
1. Install #4880 and validate its existing scheduled posting behavior. Install and validate the #4897 recruitment guards.
2. Apply the fixed-overhead repair: it refuses a missing scheduled ledger helper and active legacy staff without contracts. The weekly processor charges fixed overhead only, posts through the scheduled receipt helper, and identifies new rows with overhead_only=1. Historical rows remain untouched.
3. Apply the single-authority payroll repair: closed UTC weeks only, elapsed-time salary proration, verified bonuses, frozen amounts on zero-paid retry, explicit gross salary expense and balance mirror, account availability/reconciliation checks, duplicate receipt guards and no direct profile cash write. Existing player ledger trigger projects cash. Both processors share the scheduled-finance advisory lock. Paid/partial records are not replayed. Tax withholding uses the existing withholding RPC and corresponding city transfer.
4. UI distinguishes overhead-only weekly settlements from total payroll, with no unsupported claim that overhead shortfalls suspend employees.

## Remaining gates
- The four salary overlap fixture calculations ran successfully as a read-only SQL expression against live PostgreSQL. Neither repair script nor the new harness has been installed/executed. No end-to-end wage transfers were tested.
- The repair is intentionally incomplete for funded salary reserves, partial payroll receipts, terminated/disputed obligations, and historical wage deductions. Funded reserves are explicitly held for review, not consumed or returned automatically. Existing default reserve terms make this a material blocker to ordinary recruitment. Resolve reserve release/consumption, tax and legacy mirrors before scheduling. Existing termination uses a pooled system account and reserve release bypasses withholding; do not assume it is safe.
- Existing ledger drift blocks payroll for mismatched company/player balances. City accounts must exist for tax transfers; city opening balances and historical refunds remain separate recovery work. Generic finance_transfer uses get-or-create account selection; prechecks prevent ordinary missing accounts but concurrency and lock-order tests are essential.
- Proration uses elapsed UTC time, an explicit proposed design choice; no change to existing signed contracts or historical rows. Review policy for trial, suspended, disputed and terminated employees, missed periods and notice before activation.
- SQL scripts are manual proposals; no automatic scheduler, schema changes or balance updates performed. Apply in a controlled maintenance window only after dependency, fixture, full CI and reconciliation gates pass. No salaries or historical refunds were paid.
