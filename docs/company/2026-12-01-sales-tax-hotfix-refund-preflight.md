# Production company sales-tax hotfix and refund preflight — 2026-12-01

PR #4880 was merged but the scheduled-finance migration was not installed when checked. The live resolver still capped the percentage-point city tax at 95%. A narrow production hotfix was applied directly (see supabase/production-repairs/20261201_company_sales_tax_hotfix.sql). It is superseded by the merged migration when installed. It converts percentage points to fractions, selects the law effective at trading-date noon UTC, serializes demand runs, rejects future/null target dates and skips existing settlements. It preserves existing service-role-only execution and does not alter money or replay historical rows.

Verification: live function contains corrected formula and settled-day guard; authenticated execute false, service-role execute true. London 8% yields $80 per $1,000; Portsmouth 5% yields $50. The fully settled 30 November date was invoked with an assertion that no new rows were processed; assertion passed. Historical 463-row total and $509,054.40 excess remain unchanged.

## Historical reconciliation
All 463 demand rows match exactly one city tax receipt and one company income mirror. All 116 treasury groups match by city, ORIGINAL demand created_at UTC date and rounded tax amount. Seven receipts for Oct 4 had paid_at updated Oct 5, explaining initial date-group mismatches. The original treasury rows have no individual reference IDs, so this is a verified group match, not an individual ledger ID attribution.

| City | Rows | Company refund | Treasury reversal | Rounding difference (reversal minus refund) | Treasury balance after reversal |
| --- | ---: | ---: | ---: | ---: | ---: |
| London | 405 | 507384.00 | 507465 | 81.00 | 2097580 |
| Portsmouth | 58 | 1670.40 | 1624 | -46.40 | 50843419 |
| Total | 463 | 509054.40 | 509089 | 34.60 | |

Both cities have sufficient uncommitted legacy treasury balances and total_tax_collected. This does not establish that corresponding unified city accounts are reconciled or that refund money can safely be posted through every existing spending path.

## Proposed settlement (not executed)
- Obtain explicit approval for historical cash correction and verify the full ledger migration against a disposable database first.
- Freeze the exact receipt manifest and re-run the preflight under locks. Exclude any already refunded demand ID using a durable unique refund receipt.
- Record company cash credits and treasury reversals with source-linked immutable correction records and corresponding balanced financial ledger entries where supported. Preserve original tax transactions and expose refunds separately in P&L/tax reporting. Do not replay daily demand or silently rewrite old balances.
- Treat the $81 London and -$46.40 Portsmouth rounding differences as explicit system rounding adjustments, not extra player credits. Review city ledger migration and missing company accounts before posting any funds.
- Validate all resulting company and treasury deltas, ledger balances, permissions and retry behavior before committing. Do not run any refund automatically.

The full #4880 scheduled posting migration is still pending production validation/deployment. No historical refunds or account opening balances have been applied.
