# Phase 20 release record

[Master gameplay validation matrix](gameplay.md) tracks the automated gate and remaining authenticated journeys.
Refs #5444 and #5464. **Hold production on legacy.** Baseline fe2b70d includes #5484. No open PRs at initial review. All heads from #5465 through #5487 were verified as ancestors of daeed6c, including the #5476 gig follow-up. Main 19155d9 also includes #5488 and #5489. Verify all fixes on the same candidate.

## Integration evidence

[Run 50907743795](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50907743795) on f68cece8 passed typecheck, baseline lint and build in both modes. Raw lint remains open. [Matrix failures](matrix-failures.csv) includes suite setup errors. This run predates the latest fixes.

| Mode | Passed cases | Failed cases | Failed files |
| --- | ---: | ---: | ---: |
| Legacy | 6747 | 177 | 112 |
| V2 | 6739 | 185 | 116 |

Main 79f689f contains #5490–5496 covering the validation harness, account forms, finance, lottery, onboarding, band links and radio isolation. Recheck with #5497–5499 covering lint, first-owner eligibility and mode-specific navigation and poster checks. The nine V2-only failures passed focused reruns. Check final integrated results separately.

Run `node scripts/ui-v2-route-check.mjs` to check the full route, view and boundary inventory. Static indicators are triage only. At 79f689f there were 134 direct flag references, 121 shared scaffold references, 102 admin entries, 88 redirect entries and 52 requiring composition review. Inspect nested controls and dialogs on every route. The source column points to the route component or inline router.

[Responsive CI](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50907284488) passed both modes. Offline captures comprise 150 synthetic workspace fixtures and 30 isolated signed-out account screens. No authenticated acceptance credit. Keep all visual cells pending until staging review.

### Combined candidate on 79f689f

[Run 51048880943](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51048880943) on fe2aef8 merged the following PR heads on a separate validation branch. No overlapping paths among these fourteen diffs and no Git conflicts. This is an integration order, not merge clearance. Require each PR's own gates and a rerun after rebasing. In particular validate SQL inputs before relying on downstream festival tests.

| Batch | PR and abbreviated head in applied order | Remaining risk |
|---|---|---|
| Inventory and tooling | #5500 5eac613, #5497 4ef3665 | Raw ESLint still fails locally with 2,853 errors and 253 warnings on Node 24 |
| SQL references, reconciliation and currency | #5507 ce6d36f, #5508 26af578, #5509 be4c480 | Full clean replay, authoritative balances, upgrade and licence transactions |
| Entry and routing | #5498 c4c9e69, #5499 e1b266b, #5501 390d3d8, #5502 06ea159 | Deep links, real outfits, recovery on mobile |
| Stage | #5503 7538ca9, #5504 d1b682c | TV studio still has 394 meshes against a strict limit below 45 |
| Attendance and news | #5505 864425f, #5506 9346709, #5510 1c858cc | Double submission, nested membership permissions, local midnight rollover |

Both flags passed route inventory, TypeScript, baseline lint and production builds. Each failed **113 of 6,987 cases in 87 of 1,216 files**. 6,874 passed in each mode. [The exact failure sets](candidate-b-failures.csv) match. The smaller candidate A had 123 failures per mode with a different suite and TV check. Do not infer ten confirmed fixes from aggregate counts.

[Run 51050909853](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51050909853) on 510e0c7 added #5511–5514 without merge conflicts. Both modes reached unit tests after typecheck, lint and build. Track subsequent changes separately.

| Follow-up | Local evidence | Open gate |
|---|---|---|
| #5511 replay probe | In-memory reproduction of 42703 and isolated schema and currency experiments | Full historical replay and review of deployed dependencies before any corrective migration |
| #5512 festival shell | 32 passed and 2 failed per flag | Resolve pre-read reconciliation expectations against scheduler authority, verify cancellation and refunds |
| #5513 account links and About | 2 passed per flag and signed-out captures at five widths | Complete registration, reset and resume |
| #5514 agreements | 5 passed per flag including mismatched profile rejection and fee currency | Two-character server authorization, acceptance and settlement |
| #5515 broadcast | 2 passed per flag including retry and account isolation | Confirm withdrawal and publication scope |
| #5516 social activities | 12 passed and 1 failed per flag including all four form tests passing | Validate invitations, blocked accounts, group cost metadata, plans beyond the 200-row read limit and quality thresholds |

The matrix's next review column covers every entry, including direct dialog, form, tab and table references found in the view source. Jobs and Premium Store delegate to redirects, Wellness re-exports the flagged implementation and three hubs delegate to CategoryHub. Check inherited UI, dynamic content and runtime access manually. Static indicators describe the original main snapshot. Visual and gameplay acceptance remain pending.

### Main integration at e5ebb62

All PRs #5497–5516 merged. The route review update 2001512 and replay follow-up f775bd1 missed the merges. This patch restores the former. #5517 carries the latter. [Main validation](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51053172555) must be assessed independently.

Local Chromium rendered agreements, consent, social lists, activity details and invitations with synthetic query data. Both flags at 390, 768, 1280, 1440 and 1920 px on original 79f689f and integrated e7e262b yielded 100 captures. Agreements measured 398 px across at 390 before. No document overflow was detected after. No authenticated credit. Participant, contribution and artwork tests passed 17/17 per flag on the attendance patch. Verify RSVP, finalisation, reduced motion and reader announcements in staging.

### Merged baseline f8b4d80

Main now includes #5517–5521, recovering the two previously missed changes. The tree equals c4ad4ea from [run 51125853182](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51125853182). Both modes passed route checks, TypeScript, baseline-aware lint, production builds and 5/5 Chromium entry checks with simulated sessions. The latter cover the production width gate, deep links and explicit full-game entry. They do not verify account authentication or live data.

Both modes passed 6,902 of 7,005 cases. The [failure register](candidate-b-failures.csv) marks 103 identical remaining failures across 81 files and ten cleared since fe2aef8. Two outstanding messaging contracts assume older pagination and group subscription designs. Retain character checks and private group refresh hints during review. Raw lint on e5ebb62 reported 2,853 errors and 253 warnings.

The family patch separates unavailable history from an empty result, waits for a matching parent before mounting care and school hooks, and reads the stored interaction notes column. Verify the server denies unrelated profiles across direct navigation, sibling switches and revoked access. Exercise co-parent, milestone, school and coming-of-age paths on an isolated fixture.

### Draft integration register

[Candidate 6e2ecf2](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51148280833) combines #5522–5524. Both flags passed typecheck, baseline lint, builds and all five simulated browser entry checks. Each ran 7,021 cases with 6,918 passing. All 103 failures match f8b4d80 by test name. No failure was excluded.

| Draft | Evidence per flag unless specified | Open release checks |
| --- | --- | --- |
| #5522 family | 8 targeted passes | Parent and co-parent revocation, school and milestone writes |
| #5523 band offers | 16 targeted passes | Escrow amounts, permissions, profile transitions |
| #5524 departure | 18 targeted passes | Confirm with expendable fixtures and verify leadership restrictions |
| #5525 crafting | 15 targeted passes | Recheck tier filtering in the combined suite |
| #5526 housing | 96 targeted passes | Inspect artwork and expanded catalogue performance |
| #5527 governance | 25 targeted passes | Historical RPC identity is ambiguous. Multi-character writes blocked pending verified SQL. Posting and draft editing unavailable |
| #5528 funding | 33 targeted passes | Confirm real wallet, currency, member scope and ledger conservation |
| #5529 historical replay | Two synthetic profiles and balanced retry in PGlite | Separate archived and canonical currency policies. Full restore and deployed objects unverified |

The #5523 and #5524 agreement changes merged cleanly in that order. [Candidate 376386b](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51150934305) adds #5525–5527. Validate #5528 and the isolated #5529 lab separately before retesting the whole set.

The family and band capture archive contains 80 Chromium images comparing f8b4d80 with 6e2ecf2. Child detail, family timeline, band agreement dashboard and departure were mounted with synthetic state in both modes at five widths. No document overflow was measured. Authenticated shell, artwork approval and real device checks remain pending.

### Merged through #5530

[Run 51152451772](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51152451772) used a3136f1, identical to the tree of adb2c18. Both flags passed TypeScript, baseline lint, production builds and all five simulated browser entry checks. Each passed 6,942 of 7,044 cases, with 102 failures in 80 files. Crafting and dog portraits cleared. The rehearsal funding assertion expected a removed type cast. Two procedural clothing tests still assumed fallback meshes when canvas compositing succeeded in CI. All three stay open pending combined verification.

[Main run 51280940551](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51280940551) on 1a3a4b1 through #5554 passed builds, baseline lint, typechecks and 5/5 simulated Chromium entry checks in each mode. Both flags passed 7,043 of 7,145 cases. The same 102 failures reproduced across 80 files as on a3136f1. The festival follow-up passed 65 targeted tests per mode. Verify the last admission, stale character and purchase refresh in staging with two isolated accounts.

### Festival and character action follow-ups

- #5557 checks the combined admission allocation against product availability in the directory, on-sale filter and checkout. Added 22 missing paths to the festival inventory including nested companion and edition routes. Validate purchase, retries and resumption on a staging character.
- #5558 blocks a band debit after the active profile changes even with unchanged balances. 40 tests per flag.
- #5559 keeps one active surface texture for paired limbs. 28 tests per flag cover canvas drawing and fallback geometry. Check late image arrival and movement on physical devices.
- #5561 checks attendance identity on check-in and departure. 85 tests per flag. Verify scheduled completion against real server time.

[Initial combined run](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51282518290) on dff9d29 includes the four branches before the later #5557 visual and inventory corrections. Retest together before promotion. The 60-image festival archive covers five widths in both modes on the directory, overview and ticket page. In the 390 px enabled fixture, page height fell from 2,036 to 1,463 px. No horizontal document overflow. Fixtures used isolated pages, synthetic data and a stale product count. Staging and shell checks remain pending.

### Availability and navigation retest

[First #5557 run](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51281533493) passed 7,049 of 7,148 cases per mode. Against 1a3a4b1 six existing failures cleared and three visitor-guide sales assertions failed. The follow-up normalises admission availability once before the page renders, including partially exhausted allocations. The register keeps the three open until the integrated suite confirms them.

#5562 adds exact display of record money, separate award and record cards, and filter navigation. The 90 archive images cover both modes and five widths with synthetic responses. The four comparisons cover history, awards, hall of fame and statistics. Records has after-only captures. #5563 keeps the atlas from displaying a direct route through missing stops. Staging must verify both maps after filters, style reload and transition into the planner.

## Master checklist

[Route matrix](routes.csv) covers 497 JSX entries including layouts, index children, redirects, catchalls and admin boundaries. Paths include parent scopes and festival patterns. Boundary describes JSX nesting only. For each row record legacy, enabled and responsive results with SHA, evidence link or blocking issue. Test cold deep link, back, reload, query persistence, missing or inaccessible IDs, empty/error/retry and normal actions. A redirect passes only if its final target preserves the intended action and state.

[Failure register](main-failures.csv) tracks 201 failing cases and five suite setup failures in 119 files from [main CI](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50902997853). 6714 passed. Build skipped after unit failure. Local pass means a targeted rerun on a draft only. Keep each row open until integrated CI passes.

- [ ] Check each phase discussion for outstanding follow-ups. Confirm visual references and baseline measurements.
- [ ] Register, verify email, start and resume onboarding, create/select/switch characters, reload, reset password, log out and confirm cached private data clears.
- [ ] Dashboard, objectives, news, schedule, action shortcuts, inbox and persistent HUD. Match identity, status, clock, AP, skill XP, location and cash to the selected profile after writes and switches.
- [ ] Character, gear, health, appearance, inventory, skills, university, learning and progression. Check real portraits, equipment persistence, timers and one completion reward.
- [ ] Create/join/manage band, permissions, invitations, members, rehearsals, setlists, booking, gigs, viewer, results, equipment repair, touring, travel conflicts and recovery.
- [ ] Write, collaborate, record, release, chart and share. Verify ownership, recording cost, duplicate submit protection, royalties and time zones.
- [ ] Friends, family, dating, block/mute/report, invitations, public rooms, private messages, groups and notifications. Use two accounts and two sibling characters. Verify denial, no stale identities, reconnect, unread state, pagination and background resume. #5485 addresses attribution and unread timers.
- [ ] Careers, jobs, businesses, staffing, properties, banking, transfers, credit, shop, crafting, VIP and payment sandbox. Compare before/after integer minor units and currency against authoritative receipts. Require balanced entries, unchanged totals on rejected/replayed actions and identical legacy outcomes.
- [ ] World, cities, venues, public and managed festivals, tickets, attendance locks, live stages, media, social posts and privacy. #5486 repairs seven deep links. #5487 covers stage motion boundaries and floor wear.
- [ ] Companion, narrow full game, desktop mode, keyboard, orientation, touch, safe areas, zoom, reduced motion, screen reader names, focus and modal escape. Verify admin/role boundaries, special modes, coma, festival and replay exceptions separately.
- [ ] Compare real before/after screenshots at 390×844, 768×1024, 1280×720, 1440×900 and 1920×1080. Review charcoal panels, gold actions, purple development, labelled green gains, spacing, readable type, local tabs, contextual navigation, photography, portraits, HUD and duplicated actions. Fixtures cannot sign off a route.
- [ ] For both builds measure five identical cold and warm traversals, React commits, request counts per operation, cache invalidation after writes, payload sizes, lazy images and idle subscriptions. Compare 60 seconds visible and hidden. Investigate any new polling, repeated identical reads or detached listeners.
- [ ] Both configurations pass typecheck, lint, production builds, native, Vitest, browser, integration, SQL reset and CI gates. Rehearse rollback, record release owner approval and keep this record open until verified.

## Isolated database proposal

[Gig](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50902998009) and [coma](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50902997795) reset fail at statement 2 of 20260722102540 with 42703. The earlier 20260719120000 defines owner_type/owner_id and linked_finance_account_id. The later CREATE IF NOT EXISTS skips a different profile_id and balance_minor schema. Its first index fails, and its subsequent grants, policies and routines also assume that different shape.

In a separate database review, classify actual objects read-only using scripts/supabase/classify-migrations-against-live.mjs against an approved clone. Inventory both shapes, dependent functions, grants and policies. Test a clean-install baseline on disposable databases that separates the conflicting definitions and compiles dependent functions against the approved canonical schema. A migration appended after the failure cannot fix fresh replay. For already deployed instances use only an approved forward migration after reconciling ownership and ledger balances. Never infer band/company ownership as player ownership, duplicate balances, fake history, skip a gate or grant broader access. Test both schema lineages, idempotency, cross-owner denial, ledger equality and restore from backup before review. No SQL applied here.

## Reversible rollout

1. Build immutable legacy and enabled assets from the same SHA using VITE_UI_V2_ENABLED=false and true. Only the exact string true enables V2. This is a build-time setting. Keep both asset trees available, record hashes, and keep production pinned to legacy.
2. On isolated staging use sanitized fixtures and sandbox payments. Run the matrix, switch enabled to legacy and back, reload old tabs and deep links, and verify saved progress, pending operations, sessions and balances survive. Confirm no stale chunks or repeated writes.
3. Proposed gates require all rows signed off, all suites green, zero critical/serious axe violations, no viewport overflow or unhandled errors, no incorrect totals, leaks or missing actions. Require p75 LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 and ≤10% regression in p95 action latency, request counts and transferred bytes versus matched legacy. Record candidate, sample and measurement window.
4. Only after explicit production approval, route sticky cohorts to the enabled build at 1%, 10%, 50% then 100%. If cohort routing is unavailable, hold at staging. Require at least 24 h and 100 sessions per step, review authentication, action success, messaging delays, JS errors, RPC failures and database load by build. Exclude message bodies, tokens and personal data from telemetry.
5. Immediately revert on any privacy, financial or data integrity defect. Also revert for a five-minute error rate above 1% or action success down over one percentage point vs legacy. Route all traffic to the pinned legacy artifact, invalidate HTML caches, retain old chunks, confirm fresh and resumed sessions and reconcile receipts without replaying writes. Record incident and repeat staging. No database rollback for a UI switch. Retire legacy only after validated rollout and separate approval.

## Evidence collection

Run the UI V2 integration validation workflow on the exact candidate SHA. It builds with local-only configuration and never deploys. [Media social checks](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50905372797) passed typecheck, regressions and build in both configurations on #5485. [Responsive checks](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/50905372750) failed both builds at the heap limit, seven companion tests in both modes, seven enabled gate tests and legacy label contrast. #5489 targets these failures. #5488 targets city identity, loading and payloads.

The integration workflow also runs the normal production view-entry browser regression against each built flag. It uses fresh synthetic authenticated contexts, no URL overrides and an intercepted local-only backend: the 768px and 1280px choice screens must preserve a schedule deep link into the companion or open the full schedule after explicit opt-in; 390px must automatically enter the companion and display the requested week anchor. Run `npx playwright test --config=playwright.ui-v2.config.ts` after building with the selected flag and the workflow's local-only Supabase configuration. This does not replace signed-in staging acceptance or test real player data.

Run node scripts/ui-v2-staging.mjs --list to verify the capture inventory offline. For each deployed staging build, install Playwright Chromium, use a dedicated staging character and export its Playwright storage state outside the checkout. Set RM_STAGING_ORIGIN to the exact approved staging origin without a trailing slash, RM_STORAGE_STATE to that private absolute file, RM_EVIDENCE_DIR to a new restricted absolute directory outside the checkout, and VITE_UI_V2_ENABLED to the expected true or false string. Run node scripts/ui-v2-staging.mjs. Do not use production sessions or publish raw evidence. Opening pages can trigger normal application effects including read receipts.

The script checks 34 full workspaces and 19 companion destinations at five sizes, validates the rendered flag, waits for shell content and the enabled HUD, records errors, document and main overflow, REST request counts and shell latency. Review all images manually for incomplete loading, errors, clipped controls, stale characters and missing content. A review status means capture succeeded only. Use actual devices separately. The script cannot verify financial outcomes, private messaging or signed-out journeys. Record those separately in the matrix.

## December 27 release blocker refresh

[Prioritised release register](release-blockers-2026-12-27.md) records current main CI and SQL evidence, 67 historical failing cases, all 20 open phase acceptance issues and draft corrective PRs. Keep NO-GO; do not mistake the isolated replay lab for full migration replay or a merged implementation for verified acceptance.
