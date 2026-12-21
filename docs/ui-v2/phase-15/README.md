# Phase 15 — Business and crafting
Refs #5459 and #5444. Baseline 00bd92f07ebfe0d31a6540382880f6d05986a57e. Keep VITE_UI_V2_ENABLED unset in production.

## Initial implementation
- Illustrated portfolio, company operations and industry workspaces reusing registered artwork and the shared career/finance header. Add local company search by name, industry and headquarters. Standalone Festival companies remain separately visible. Compact company and staff rows, existing tabs, deep links and owner/VIP actions unchanged.
- Existing company finance summary and game-dollar formatting retained; missing headline amounts are unavailable rather than zero and missing inputs prevent a runway estimate. No personal/band/company balance combination. Existing company operating reporting and tax definitions unchanged.
- Label, venue, recording/rehearsal studio, merchandise factory, band merchandise and PR workspace headers. Existing booking, contracts, staff, upgrades, production, inventory, sales and ad/PR actions retained. Manufacturing estimate remains separate from actual sales.
- Workshop, luthiery and cooking workspace styling with separate in-progress and completed build counts. Existing workbench, material selection, purchase, collection, salvage, reveal, instrument shop, cooking mini-games and admin tools untouched. No new polling, mutation, permission, pricing, schema or economy changes.
- Four presentation test cases and a new independent both-flag typecheck/test/build matrix. No existing gates removed.

## Validation and remaining work
Phase 14 final CI, finance, gig and dedicated career-finance matrix failed. Review logs and compare baseline failures; historical 201 unit failures and missing profile_id SQL startup failure remain release blockers. Company ownership is currently account-scoped by existing useCompanies; do not silently convert it to profile ownership in a visual PR. Test account/character transitions and existing permission/RLS boundaries in authenticated staging.

Run targeted company/recruitment, finance, label, venue, studio, merchandise, luthiery, cooking and equipment integration tests in both flag states; actual transactions and inventory reconciliation, owner/staff/non-owner, VIP gates, empty/error states and deep links; capture authenticated desktop 1280/1440/1920 and 390 mobile screenshots including the workbench and cooking game. Review specialised financial row fallbacks, detailed production/material tables and workforce/recruitment detail as follow-up work. The connector environment has no full installed checkout or authenticated staging. No repository tests/builds or screenshots executed locally. Keep draft and issues open pending validation.

## Confirmed Phase 14 baseline
- Main CI: application typecheck and configured lint passed; 201 tests failed, 6697 passed (119 failing files / 1081 passing files).
- Career finance matrix: both enabled and legacy typecheck and production builds passed; both targeted suites had 24/25 tests pass, including the two new currency-boundary tests. The failing case in both modes is Banking.personalTransfers.authority.test.ts: starts a new operation when transfer details change. No claim is made that its underlying cause is harmless.
- Finance verification: Supabase startup failed on missing profile_id (SQLSTATE 42703). These results precede this Phase 15 implementation. Keep failures visible; no financial or DB changes in this PR.
- Phase 15 initial head fe707c7: four presentation tests added, dedicated matrix configured; do not infer a pass from a prior phase's result. Authentic desktop/mobile screenshots and ownership, inventory, transaction and crafting verification are outstanding.

## Follow-up workspace refinements
- Added opt-in material search alongside existing tier filters, compact wrapping inventory/shop rows and accessible purchase labels. Existing quantities, purchase validation and callbacks unchanged.
- Compact build and collection panels distinguish unavailable timing and label the existing ten-item collected history limit. Existing timer and collection eligibility unchanged.
- Added local workforce search by name, role or status; active wage bill remains based on the entire roster, not filtered results. No new requests or permissions.
- Full CI and authenticated visual checks remain outstanding; no claim of test execution for these refinements.
