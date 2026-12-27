# Phase 20 gameplay validation

Track #5464, #5444 and Stagecraft #5550. Keep production on legacy. [Route inventory](routes.csv) covers 497 entries and 340 distinct source paths. A static match does not certify a player action.

## December 27 refresh

The expanded gate on 5e99fa1 passed **579 of 579 tests in each flag configuration** across all 74 files. The rows below record the scope of those passes. The break and recovery row uses the separate #5624 branch.

[Full two-mode run 52150383660](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52150383660) targets 5e99fa1 (#5620). The isolated SQL replay lab passed. It does not certify a live database. The [earlier CI run](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52142892317) had 7,321 passes and 43 failures, including wellness, recording, messaging, festivals and migration tests. See the [release register](release-blockers-2026-12-27.md) for historical migration and staging risks. Later merges #5621–5623 changed progression and messaging after this baseline.

## Earlier evidence

- [Baseline ae82749](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51419338552) passed route checks, baseline lint, production builds and Chromium entry checks with both flag values. Typecheck failed. [Refresh 2af4a44](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51419961541) includes #5592–5594. Keep full-suite results separate from focused tests.
- On the initial checkout, 362 native tests passed locally. The selected 43 files passed 255 checks per mode. The expanded [journey manifest](../../../src/testing/critical-journeys.json) includes those files, Stagecraft and the live rig regressions. Run `npm run test:critical-journeys -- --maxWorkers=2` separately with VITE_UI_V2_ENABLED=false and true and the local backend settings in the integration workflow.
- The 63c049f plus #5597 candidate passed local typecheck and 578 critical tests per mode. Both local production builds succeeded during development. Only the browser entry checks use Playwright. The remaining rows describe automated component, logic, contract or database coverage. No isolated staging session was supplied. Every last-column scenario remains open.

| Player journey | Evidence in both modes | Remaining authenticated check |
| --- | --- | --- |
| Register, recover session, create character, resume onboarding | Auth forms, profile RPC, next action | Verify email and recover after closing mid-creation |
| Write, save and rehearse a first song | Schedule, completion, starter rewards, rehearsal brief | Reload between save and rehearsal and verify one reward |
| Record, publish commercially and stream | Studio shortcut, workflow, release finance and stream ownership | Follow one recording through distribution and reconcile its first payout |
| Arrange a set and perform | Role changes, vocals plus keys, packing and handovers, gig events and consequences | Confirm booking credits, equipment ownership and replay after reconnect |
| Tour and attend a festival | Tour presentation, local slots, attendee recap | Book travel, cross midnight, check in and verify settlement |
| Education, skills and employment | Day boundary, skill caps, practice errors, shift identity and settlement guards | Interrupt a course and shift and verify a single award |
| Relationships and pets | Affinity and management panel | Check consent across accounts and care after switching character |
| Inventory, equipment and crafting | Material filters, component requirements, design submission and gear fit | Check stock debit, crafted ownership and equip after reload |
| Banking, tax, royalties and company management | Personal banking, tax amounts, income classification and accounting authority | Trace gross to net, bank and company entries, retry and reconcile balances |
| VIP, subscriptions, permissions and isolation | Membership window, role permissions, profile-scoped preferences and notifications | Renew across expiry and switch sibling characters during an in-flight request |
| Inbox, messages, social feeds and realtime | Notification durability, chat links, sharing and invite listeners | Verify private delivery, feed visibility and deduplication on two clients |
| Breaks and recovery | Calendar validation, career wear and stage readiness on #5624 | Schedule a break across a day boundary and verify the first gig after return |
| Scheduled activities and background jobs | Day schedule, completion guards and local festival time | Retry a worker across a timezone change and resume offline progress |
| Mobile, tablet and desktop mode | Fixture browser at 390, 768 and 1280 px, companion and explicit desktop entry | Repeat with real accounts at all five staging sizes and capture latency |

## Defects

- #5624 rejects invalid calendar dates, removes fabricated workload from empty history and uses the shared burnout threshold on demanding returns. All 26 wellness and longevity tests passed per flag on this branch.
- #5598 recognizes a registry data limit during Finance startup. All five workflow contracts passed. A real SQL gate must still finish.

- #5594 filters future and expired VIP rows before selecting the longest current subscription.
- #5595 preserves a custom part on repeated variant selection and invalidates stale save feedback.
- #5596 stops hidden gear panels from requesting subscription sync every 15 seconds. The regression reproduced one request on closed mount and verifies observer deactivation on close.
- #5597 separates body sway from instrument energy after [TS2451](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51419610404). Once the module loaded, 13 keyboard models failed the original reach check. Moving the wrist target toward the player restored 147 passing Phase 6 tests per mode.

Release requires full CI on the integrated revision and authenticated evidence for the open journeys. Do not infer live payment, worker or multiplayer correctness from fixture results.
