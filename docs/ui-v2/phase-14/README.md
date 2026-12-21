# Phase 14 — Career and finances (initial implementation)
Refs #5458 and #5444. Baseline 8be47d2fd80812e842919dbeb9796207b40503df. Keep VITE_UI_V2_ENABLED unset in production.

## Implementation
- Illustrated career workspace, real most-recent band and loaded performance summaries, career route shortcuts and recent gig reports. Do not label the existing 200-outcome query lifetime earnings or display unverified legacy USD aggregates in the V2 career summary. Use canonical band finance links instead. Guard overview display by loaded character.
- Illustrated finance command centre with canonical accounts (including wallet), investment, loan and net worth values; primary currency cash-flow chart and existing asset breakdown, transaction filters/pagination, separate illustrated account scopes. Do not add wallet twice or sum different currencies. Preserve tax/ledger/obligations/loans/investment actions.
- Personal banking art, compact account cards, accurate missing APR, separate bank snapshot and canonical net worth; unchanged deposits, withdrawals, savings, statement paging and band funding.
- Employment, awards and sponsorship workspace headers, compact layout, actual stored suitability or not assessed instead of invented default; distinguish active contracted value from paid amounts and handle sponsorship loading/error. Existing actions and legacy behaviour retained. Discography and history remain linked to their existing screens.
- Two currency-boundary regression cases added. Dedicated frontend CI matrix runs app typecheck, targeted finance/banking/navigation tests and build for both flag states. No existing gates removed; no new polling, schema, tax, settlement, royalty, RLS or financial calculation changes.

## Release blockers
Phase 13 final CI, Relationship UI checks, finance and gig release gates failed. Prior phases had 201 failing tests and finance/gig SQL migration failure (missing profile_id); compare exact latest failures before attributing regression. Phase 12 follow-up commits noted as missing from merged main remain separate. Do not change historical gates here.

Run targeted matrix, compare configured lint and baseline failures; verify actual ledger/currency reconciliation and account/character isolation, deposits/withdrawals/transfers, bank funding, employment, award and sponsorship actions in authorised staging. Test no-character/loading/error/empty states, filters, paging, deep links and mobile keyboard/overflow. Capture desktop (1280/1440/1920) and 390px screenshots with real permissions and data; compare visual identity and performance. Full dedicated career history/achievement/offer detail redesign and audit of legacy currency provenance remain open.

Connector editing environment has no full installed checkout or authenticated staging session. No repository tests, application builds or screenshots have been run locally. Keep draft and phase open pending validation.

## Follow-up validation review
- Phase 13 final main CI passed configured typecheck and lint; 201 tests failed / 6695 passed (119 test files failed / 1080 passed). Relationship matrix passed typecheck in both modes and its three new presentation tests, but each mode failed three existing social-safety/friendship cases (61/64 passed); builds were skipped. Finance stack startup again failed with missing profile_id (42703). These precede Phase 14; investigate separately, not suppress.
- The copied currency-filter helper compiled locally with strict TypeScript and passed 5 standalone Node assertions (currency isolation, empty/missing currencies and no mutation). This is not a full repository build or Vitest execution.
- The new career/finance workflow runs tests and builds independently after a successful installation, even if an earlier check fails; all failures still fail the job. Full matrix results and authenticated screenshots remain outstanding.
