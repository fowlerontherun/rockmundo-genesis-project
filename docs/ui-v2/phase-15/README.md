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
