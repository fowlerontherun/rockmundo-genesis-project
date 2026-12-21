# Phase 9 — Recording and Releases (initial implementation)

Refs #5453 and #5444. Baseline ffb87bb187920d25188bfbeec252e75ded02d76b. The existing default-off flag remains unchanged.

## Scope
- Cinematic studio/release workspace banners from the local artwork registry, existing booking/create actions, actual session-state counts and music workflow links.
- Compact booking history and recorded track lists, accessible selection buttons and mobile-visible booking/release steps. Retain existing wizard selections, guards, starter pass, finance handlers and audio functionality.
- Compact release and sales overview, expandable actual tracklist and format statuses, existing uploaded artwork and fallback, chart/streaming/video/promotion links.
- Manufacturing time remains a display-only estimate; elapsed time is not proof of completion. Missing costs and selected statistics remain unknown rather than fabricated.
- No new data requests, mutations, polling, schema, payout, royalties, cron or game mechanics.

## Phase 8 investigation
PR #5472 merged. Its main CI run 50843905500 failed at unit tests (119 files failed / 1074 passed); WritingWorkspaceHeader.test.tsx passed both tests. Existing recording contracts report failures involving payment, completion, AI audio and calculator behavior. No clean pre-Phase-8 baseline rerun was available, so causality is not established. Finance run 50843905589 and gig SQL run 50843905614 failed during database setup/SQL with missing profile_id (SQLSTATE 42703). Live gig frontend unit/lint/typecheck/build and browser/axe jobs passed. Do not change or suppress these gates in this PR.

## Before merge
- Run targeted recording and release suites in both flag configurations, including productionPresentation.test.ts, existing recording safety tests, starter booking, release artwork/recovery and release financial/ownership suites.
- npm run typecheck; npm run build with VITE_UI_V2_ENABLED=true and unset; compare changed-file lint to main. Reproduce historical failures on baseline.
- Authenticated booking/cancellation/reschedule/completion, solo/band/label/first-song flows, release creation, manufacturing, stock, distribution, royalty and sales accuracy, role and character-switch isolation. Review existing account-level legacy release fallback independently; no changes to query ownership here.
- Capture real authenticated and fixture screenshots at 1920, 1440, 1280 and 390px; compare to approved music concept (studio banner, dense panels, gold actions). Verify keyboard/contrast, dialog scrolling, missing artwork, network errors and performance/flag rollback.

Connector editing environment cannot clone GitHub or install dependencies. The standalone productionPresentation source was copied into a temporary local directory and compiled with global tsc --strict --target es2020 --module commonjs. Seven Node assertions passed (unknown/empty session counts, authoritative status counts, manufacturing elapsed, elapsed deadline, invalid range, missing start). This does not constitute repository Vitest or application typecheck. Full repository tests, builds and browser screenshots have not been executed here; the original music production concept was visually inspected in the conversation. Keep draft pending validation. Further workflow simplification and full release-detail visual integration remain open.

## Follow-up review
- CI for initial Phase 9 head 524715a passed application typecheck, configured lint, critical Live V1 journeys, three new production-presentation tests and two Phase 8 presentation tests. The live-gig frontend job passed its default build, unit checks and the separate gig browser/axe job passed. These do not certify V2 recording/release pages or the enabled build.
- Main CI 50848763621: 119 test files failed / 1075 passed, 201 failing tests. The preceding Phase 8 run had 119 failed / 1074 passed and 201 failing tests. Comparing the distinct FAIL log entries (206 including suite-level entries) found identical sets in the two runs. Recording safety contracts are among these. Finance and gig SQL gates again failed on missing profile_id (42703). This is evidence those failures predate Phase 9, not proof they predate Phase 8 or are harmless.
- Follow-up adds local release search across actual loaded track titles, filter reset, accessible selection state/name, and aggregate quality that stays unknown unless all track ratings are present (including valid zero). Two additional regression cases added. These follow-up changes require fresh CI; no tests or builds for the new commit have been run locally. No transaction or query changes.
