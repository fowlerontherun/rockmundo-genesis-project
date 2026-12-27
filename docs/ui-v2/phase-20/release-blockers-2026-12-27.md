# Release blocker register — 2026-12-27
Refs #5464 and #5444. **NO-GO.** Keep production pinned to legacy. This is a living release register, not acceptance signoff.

## Evidence from actual main
- Current SHA: `4836bf6471d95ec8a2400705b7f18f6728c618de`, merge #5603. No pre-existing open PRs at the initial check.
- [Main CI 52085050911](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52085050911): typecheck, configured lint and native job passed at review; unit tests still running. Do not attribute an older result to this commit.
- [Current Gig release gate 52085050915](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52085050915): frontend unit/lint/typecheck/build and real browser/axe jobs passed; SQL job failed. Error excerpt: 2026-12-27T09:03:44.7196136Z ERROR: column "profile_id" does not exist (SQLSTATE 42703) / 2026-12-27T09:03:44.7212518Z At statement: 2 / 2026-12-27T09:03:44.7213347Z CREATE INDEX IF NOT EXISTS idx_bank_accounts_profile ON public.bank_accounts(profile_id)
- [Current Luthiery Phase 6 52085050944](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52085050944): 145/148 focused cases passed; upright bass L 0.1334768, viola L 0.1383655, cello R 0.2524916 against <0.13. SQL stack also failed.
- Last completed full CI [51832427797](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51832427797), SHA e24c1430: 7267 passed, 67 failed (7334 total); 1235 passing files, 50 failing files. Typecheck/configured lint/native passed; build and downstream SQL skipped. See [exact failure cases](release-failures-2026-12-27.csv). This is a historical single-run baseline, not a fresh dual-mode result. Earlier 102-failure baseline was on different code/test inventory; do not infer 35 fixes without comparing exact cases.
- Earlier [both-flag candidate](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51280940551) passed typecheck, configured lint, builds and simulated browser entries, with 102 failures per mode. No authenticated credit. Re-run full integration on current candidate.

## Prioritised blockers

| ID / priority | Root cause or confirmed symptom | Affected functionality | Corrective implementation / evidence needed | Status |
| --- | --- | --- | --- | --- |
| SQL-01 P0 | 20260722102540 conflicts with canonical 20260719120000 bank_accounts; 42703 at idx_bank_accounts_profile after CREATE IF NOT EXISTS | Empty restore, finance, gig and luthiery SQL gates | Existing isolated PGlite replay in scripts/phase20-replay proves failure and private isolation only; automate its run, then design a separately reviewed canonical bootstrap and forward-only upgrade on approved disposable clone. Verify all later consumers incl. 20260827180000 (42P01 if only facade isolated), grants, journals, owner/currency and full reset. Never add a late migration as a supposed fix to earlier replay, skip old SQL, fake history, or widen RLS. | Blocked on full replay and schema review |
| SQL-02 P0 | Deployed and repo migration versions diverge; authority/currency not established by history | Bank funding, festival upgrades, wallet and tax | Read-only live object classification on approved clone, compare definitions, reconcile two owners and currencies, run repeat/concurrent/denied writes and balanced receipts. Existing #5529 lab is synthetic only. | Open |
| CI-01 P0 | Last completed main 67 failures across 50 files, fresh unit run unfinished | All release workflows | Exact case register; inspect each runtime or current authority. Rebase both flags, verify full lint/typecheck/build/test/SQL and real browser; no test disabling or assertion weakening. | Open |
| ID-01 P0 | Ambiguous maybeSingle PGRST116 treated as absent; old test expected private contact data in public stage name | Onboarding, sibling accounts | Draft #5605 fails closed, blocks unavailable wizard, tests opaque identity, explicit metadata, denied read and no duplicate insert. Run exact PR tests and authenticated multiple-character scenario. | Candidate, not verified |
| STAGE-01 P1 | Three unreachable actual instrument grips; old contact trajectory moved wrist beyond reachable rig | Viola, cello, upright bass, Stagecraft and luthiery | Draft #5606 recalibrates physical instrument and contact trajectory together, keeps original threshold and exercises stroke extremes; real rig tests and WebGL review required. | Candidate, not verified |
| STAGE-02 P1 | TV geometry and TOTP archive, camera, phrase and crowd-audio failures | Concerts and archived broadcasts | Verify exact remaining failing tests; inspect model anchors, preserved appearance, bounded mesh counts, frame performance and deterministic seeks. | Open |
| TX-01 P0 | Recording completion/payment and notification contracts fail; server semantics not yet reconciled | Booking, paid receipts, songs, XP and scheduler | Verify exact deployed RPC, no double payment, correct member scopes, terminal ordering and retry. No payout or schema changes without review. | Open |
| STAGING-01 P0 | No authorised isolated staging sessions available in this review | Privacy, transaction integrity, scheduled completion and rollback | Existing scripts/ui-v2-staging.mjs with approved staging origin and storage state; exercise two accounts and sibling characters with sandbox payment fixtures. Record receipts, denial and real screenshots; never use production sessions. | Blocked |
| ROUTE-01 P1 | 497-entry route matrix has outstanding manual and authenticated evidence | Remaining legacy views, role boundaries, direct links | Test actual mounted components, nested dialogs, error/empty states, mobile/desktop bridge and admin; convert proven remaining legacy views in focused patches. | Open |
| PERF-01 P1 | No same-candidate authenticated cold/warm, request or GPU timings | HUD, feeds, mobile, stage | Matched legacy/V2 captures, baseline performance and device tests; preserve data refresh correctness. | Open |
| ROLLBACK-01 P0 | Dual-build staging switch and asset rollback not verified | Production rollout | Rehearse legacy/V2 asset switch and in-flight receipts with approved staging, record GO/NO-GO and owner approval. No production toggle. | Open |

## Phase acceptance review
All 20 phase issues #5445–#5464 were checked and remain open with acceptance unchecked. Implementation merges do not close these requirements. Use existing route matrix and phase reports; verify each outstanding check on the same release candidate.

| Phase | Issue | Outstanding acceptance evidence |
| --- | --- | --- |
| 01 | #5445 | Design tokens, representative screen, legacy isolation, contrast/focus/reduced motion and baseline performance |
| 02 | #5446 | All route and admin/mobile boundaries, restore/deep links and scroll |
| 03 | #5447 | HUD values, level cap and selected-character isolation |
| 04 | #5448 | Artwork source and fallback, portraits, cropping and payload budget |
| 05 | #5449 | Real new/solo/established dashboard and every action |
| 06 | #5450 | Identity, equipment persistence, permissions and drilldown |
| 07 | #5451 | Multi-band roles, rehearsal, setlist, equipment and treasury |
| 08 | #5452 | Songwriting resume/complete, collaboration, actual quality and costs |
| 09 | #5453 | Booking, completion, release, charge and error recovery |
| 10 | #5454 | Gig states, viewer, travel readiness, Stagecraft and payments |
| 11 | #5455 | Create/edit tour, rest/travel/timezone, totals and reminders |
| 12 | #5456 | Skill unlocks, XP, reading, attendance and professor locations |
| 13 | #5457 | Consent, Frinder/family and unrelated-profile denial |
| 14 | #5458 | Exact financial currency, account scopes and pagination |
| 15 | #5459 | Owner/staff writes, crafting and equipment authority |
| 16 | #5460 | Map filters/pins, city deep links, travel and timezone |
| 17 | #5461 | Organizer/attendee/artist/public isolation, scheduling and return path |
| 18 | #5462 | Real-time messages, notification, privacy, media and actual share export |
| 19 | #5463 | 390px, tablet portrait/landscape, desktop, login/logout and mobile bridge |
| 20 | #5464 | Full route signoff, same-SHA dual-flag CI, rollback and approval |

## Validation work in this batch
The existing integration workflow now also runs the non-deployable PGlite replay lab independently. Existing real Supabase SQL gates remain mandatory and unchanged. The workflow dispatch and PR path filter allow testing both VITE_UI_V2_ENABLED values; no staging secrets and no deployed database connections are added. Code changes in #5605 and #5606 are separate draft candidates, not merged into this evidence branch. Test them independently, integrate in validated dependency order and rerun against the exact final main SHA.

No local installed checkout, dependency access, Docker/Postgres or authenticated staging session was available for this review. No production database, migration history, payout, flag or other infrastructure changes were made. No actual browser screenshot or end-to-end gameplay claim. Keep issues open and release **NO-GO** until gates pass and explicit approval is obtained.
