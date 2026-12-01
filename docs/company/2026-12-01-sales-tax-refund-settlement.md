# Historical company storefront tax refund settlement — 2026-12-01

## Status
The live percentage conversion fix is installed; PR #4884 is merged. PR #4880 is merged but the company scheduled-finance posting table and weekly ledger posting function are still absent in production.

The original 463 overcharged demand IDs match 463 company income mirrors, 463 city tax receipts and 116 treasury ledger groups. The exact ID-and-amount manifest MD5 is 071e4f5d0a07e8a91ecd8809324885f0. No original demand or city receipt IDs are linked to unified ledger transactions. London's unified city account holds $450 (nine travel-tax transactions); Portsmouth has no unified account. Three companies lack primary accounts.

## Proposed settlement boundary
Because the defective transactions affected legacy cash only, refund the legacy company and treasury balances only. Do not debit unrelated travel-tax funds, seed accounts or post new unified-ledger credits without reconciling the original cash history. Each original demand ID and receipt ID can appear once in the new private receipt table. Each receipt links to the new company and treasury corrections, preserves the original tax amount, records the exact company credit, whole-dollar treasury debit and rounding difference, and marks the unified ledger reconciliation outstanding.

- 10 companies receive $509,054.40 total.
- London treasury reverses $507,465 against $507,384 of company credits (+$81 rounding).
- Portsmouth treasury reverses $1,624 against $1,670.40 of company credits (-$46.40 rounding).
- Net legacy treasury reversal $509,089; net rounding difference $34.60.
- Original demand, company income and tax receipts are not rewritten.
- Refunds use transfer_in / tax_refund; they are not new operating sales, owner funding or a current-period tax charge. The company analytics chart reports them separately. Historical corporate-tax periods may need an independent review because the original tax defect depressed net trading revenue.

## Tested
The exact script was executed on the live database in preview mode and rollback_test mode. The latter performed the guarded writes inside a subtransaction, asserted receipt count, expected amounts and company/city balance deltas, then deliberately rolled back. A separate verification query confirmed the receipt table was absent and there were zero company refund transactions and zero city refund entries. No refund payments were retained. UI regression test added but not run in this session. No full migration or scheduler deployment was performed.

## Execution gate
This is a manual production-repair script, not an automatic migration. Default preview mode remains non-mutating. Only after explicit approval, UI deployment and a fresh preflight, select apply mode; no amounts or manifest constraints should be loosened to bypass a failed validation. The script refuses an inconsistent partial batch; a completed batch is checked and treated as a no-op. Its committed-retry path has not yet been exercised on a disposable database. A fresh production snapshot should verify before/after balances and all receipts if application is authorized. A future unified-ledger reconciliation must include these receipts and the original transactions together, rather than replay credits individually.
