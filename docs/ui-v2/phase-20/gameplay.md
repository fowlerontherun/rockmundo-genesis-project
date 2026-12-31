# Phase 20 gameplay validation

Track #5464, #5444 and Stagecraft #5550. Keep production on legacy. [Route inventory](routes.csv) covers 497 entries and 340 distinct source paths. A static match does not certify a player action.

## Jam session hosting, character switches and XP reconciliation

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main e2b9a38](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52851726578) | 7,558 / 9 | 7,558 / 9 |
| [Combined 3f9be01](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52852375826) | 7,584 / 1 | 7,584 / 1 |

The [case comparison](gameplay-failures-3f9be01.csv) shows eight corrected migration checks and no new failures. #5691 distinguishes explanatory comments, complete SQL identifiers and the profile activity trigger from invalid jam triggers. All 38 focused checks passed per flag. Historical SQL is unchanged. This does not certify deployed schema compatibility.

#5692 resolves the active living host on multi-character accounts, checks state changes and reward receipts, resets the lobby on character changes and exposes retry after failed reads. All 13 focused checks passed per flag, including mocked host authorization, stale results and group XP. The expanded local critical journey gate passed 852 tests in 122 files per mode. Both revisions passed typecheck, CI lint, production builds, five Chromium entry checks per mode and synthetic replay. Routes matched 497 entries and 340 source paths.

Hold rollout. TV studio geometry still exceeds the mesh budget. DB-C01 and signed-in journeys remain open. No isolated staging credentials were available. On staging, switch between two characters while a jam is active, retry after disconnect, overlap cancellation and completion, and reconcile each participant's saved XP against history. Reward writes precede the final status update and are not atomic. Neither PR is deployed by this validation.

## TV crew tracking and live performance

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main ec0d595](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52707717899) | 7,557 / 9 | 7,557 / 9 |
| [#5689 cca6a96](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52707987714) | 7,558 / 9 | 7,558 / 9 |

The same nine cases failed across all four runs. Stage cargo now passes on main after #5684. The remaining failures are the TV studio mesh budget and eight migration contracts listed in the [previous comparison](gameplay-failures-29a3705.csv). Both revisions passed typecheck, lint, production builds and five Chromium entry checks per mode, plus synthetic replay. Route inventory matched 497 entries and 340 source paths.

#5689 aims the handheld rig from its current position and binds crew references once per venue. A 120-frame regression checks aim, target switching, reduced motion and zero repeated studio traversals or name searches from the bound updater. No frame-rate improvement was measured. Locally, 23 focused checks and the expanded 839-test journey gate passed per flag across the existing gameplay groups. The manifest addition followed the CI run.

Release remains blocked. Verify rendered tracking across stages on desktop and mobile, the authenticated journeys below and DB-C01 banking replay. Isolated staging credentials were unavailable.

## Progression, social outcomes and festival readiness

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main dea5626](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52640903150) | 7,537 / 13 | 7,537 / 13 |
| [Combined 29a3705](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52641610575) | 7,547 / 10 | 7,547 / 10 |

[Case comparison](gameplay-failures-29a3705.csv) shows three cleared failures and no new failures. Each configuration passed typecheck, CI lint, route checks, production build and five Playwright entry checks on both revisions. Both synthetic replay runs passed. The expanded candidate gate passed 827 tests in 118 files per flag across 19 journey groups.

| Area | Automated evidence and changes | Open player verification |
| --- | --- | --- |
| Progression and education | #5683 checks every default XP boundary, invalid level caps and proposed practice limits while preserving teaching income in simulation. | Compare actual skill awards and employment payouts after daily reset. |
| Relationships and social | #5685 loads saved quality for completed activities and checks response IDs and states. The preview requires a context score of 78 before luck can yield memorable. Server scoring is unchanged. | Compare two players' memories, notifications, feed updates and chat after reconnect. |
| Festival owners | #5687 focuses the summary for unfamiliar blockers and locks editing during conflicts or saves. The cleared permit test concerns contract wording. | Reopen a locked edition, resolve blockers and verify launch permissions. |
| Registration through performance | Auth recovery, character creation, songwriting, recording, release, gigs, Stagecraft and tour tests passed in the journey gate. Stage cargo still fails in the full suite. | Register and onboard, rehearse a multi-role arrangement, release commercially, stream and perform with the selected equipment on tour. |
| Economy and ownership | Work, inventory and crafting gates passed. Synthetic replay cannot certify settlement. | Reconcile banking, tax, royalties and company balances. Check pets, equipment, VIP subscriptions, permissions and character switching. |
| Scheduling and devices | Recovery, inbox and mobile dashboard tests passed. | Interrupt background activities across time zones and compare desktop, tablet, companion and desktop mode with signed-in accounts. |

Release remains blocked by eight migration contracts, stage cargo (#5684 pending separately), TV studio geometry above budget, the separate DB-C01 bank account replay conflict and missing authenticated staging evidence. No isolated account credentials were available. Merge #5683, #5685 and #5687 before enabling this expanded test selection on main.

## Festival scheduling and commerce

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main 44e5446](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52257088438) | 7,460 / 20 | 7,460 / 20 |
| [Combined candidate bae0484](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52257985243) | 7,472 / 17 | 7,472 / 17 |

The [case comparison](gameplay-failures-bae0484.csv) shows three cleared source contracts and no new failing cases. The commerce test now checks the grouped SQL revocation against all three roles and requires the service-role grant. SQL and privileges are unchanged. Production builds, configured lint, typechecks, Chromium entry checks and route validation passed in both modes. Isolated SQL replay passed. The expanded critical suite passed 734 checks in 103 files per mode.

| Journey | Focused evidence per mode | Remaining authenticated validation |
| --- | --- | --- |
| #5664 Stage assignment and rescheduling | 15 checks including a slot shortened to 59:59 for a 60-minute set, a mismatched contract response and explicit zero DJ quality | Race two organisers and verify a single contract, slot and notification |
| #5665 Ticket and artist offers | 36 checks including exact minor-unit round trips, invalid versions and mismatched company or edition responses | Confirm accepted offer and ticket amounts against the server ledger |
| #5666 Dynamic ticket prices and vendor shares | 15 checks including negative adjustments, cleared prices, invalid shares, zero share and edition switches | Reconcile ticket purchases, sales tax and vendor payouts through Finance |

Merge #5665 before #5666, then include #5664 and both financial changes before the manifest. Release remains blocked by 17 failures per mode, the separate DB-C01 banking replay conflict and missing authenticated gameplay evidence. Browser entry checks and mocked component journeys do not verify live settlement.

## Practice and recording recovery

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main 12fcefe](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52251969334) | 7,444 / 22 | 7,444 / 22 |
| [Combined candidate 010ce4a](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52252382606) | 7,455 / 20 | 7,455 / 20 |

The [case comparison](gameplay-failures-010ce4a.csv) shows identical failures across modes. The practice lifecycle and acoustic take contracts cleared. No new failing cases appeared. The candidate includes #5660, #5662 and the expanded test manifest. Merge both implementations before the manifest.

Both modes passed configured lint, typecheck, production builds, route checks and Chromium entry checks. The isolated SQL lab passed. The critical suite passed 718 checks across 98 files per flag. Static route validation matched 497 entries and 340 source files.

| Journey | Evidence per flag | Required staging verification |
| --- | --- | --- |
| #5660 Practice scheduling and reward recovery | 41 focused checks. The booking hook rejects incomplete and mismatched receipts across a UTC boundary. Fresh SQL awards and ledger replays take separate paths. | Book the last slot on mobile, interrupt the response and verify one calendar entry and one ledger reward across retries. |
| #5662 Standard recording and acoustic or remix takes | 117 focused checks. The standard update returns audio state directly. The worker requires confirmed unstarted state and attempt history before requesting initial audio. | Verify the parent remains unchanged, replay a child take and reconcile XP, commercial release eligibility and provider attempt counts in an isolated environment. |

Release is blocked by the remaining 20 failures, the separate banking migration conflict DB-C01 and missing authenticated gameplay evidence. No isolated staging accounts were available. Hook and worker guard tests do not establish deployed worker behavior.

## Festival and social invitations

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main 3806fe6](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52182443832) | 7,439 / 23 | 7,439 / 23 |
| [Combined candidate 72e9afe](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52182852387) | 7,444 / 22 | 7,444 / 22 |

The [case comparison](gameplay-failures-72e9afe.csv) shows the Festival billing failure cleared in both modes with no new failures. Application code matches merged main 63bfe34. The candidate adds two suites to the critical manifest. Both modes passed 697 critical checks in 94 files, production builds, configured lint, typecheck, route checks and browser entry checks. Isolated SQL replay passed.

| Journey | Automated evidence | Remaining staging check |
| --- | --- | --- |
| #5657 Festival invitation to offer | Confirmed proposed headliner billing, invalid decimal recovery, edition isolation, precise fees, offer version and expired invitation state | Verify the artist receives the same terms and that an interrupted send retries once |
| #5658 Social invitation to completion | Mocked character-scoped list and deep link, unavailable profile names, acceptance, start and completion boundaries | Verify row policies with sibling characters and a separate account, accept from a notification and reconcile completion effects |

Release remains blocked. The 22 failures include the separate social quality calculation, TV studio mesh budget, database contracts, recording and practice checks. DB-C01 and authenticated gameplay validation remain open. No isolated staging credentials were available.

## Meal history and TV studio performance

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main at dispatch 0f91747](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52179972812) | 7,432 / 26 | 7,432 / 26 |
| [Combined candidate 8162700](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52180306340) | 7,439 / 23 | 7,439 / 23 |

The [case comparison](gameplay-failures-8162700.csv) shows no new failures. The candidate includes main through 1778307. Two Festival cases cleared with #5652. The third was the meal snapshot in #5654. Both configurations passed production builds, lint, typecheck, route and Chromium entry checks. The isolated replay lab passed. The candidate also passed 693 critical checks across 92 files per mode.

| System | Evidence | Remaining check |
| --- | --- | --- |
| Wellness and interrupted meals, #5654 | 17 tests per flag in both Los Angeles and Kiritimati. Duplicate, future and invalid events no longer affect the model. Missed meals accrue over the UTC day. | Confirm the proposed nutrition balance against real character history and server settlement. |
| TV studio performance, #5655 | The same seed produced 250 meshes, down from 394. Independent head transforms, geometry ownership and shadow settings passed. 32 of 33 focused checks passed per flag. | The existing under-45 mesh budget still fails. Measure frame times and inspect moving cameras and crew on real devices. |

Rollout remains blocked by 23 failures per mode and missing authenticated staging evidence across the journeys below. The [separate live-gig SQL gate](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52179191393/job/161352308090) still fails at migration 20260722102540 because the earlier bank_accounts table lacks profile_id (DB-C01). No production database changes.

## Teaching, Festival owners and mobile chat

| Revision | Legacy passed / failed | V2 passed / failed |
| --- | --- | --- |
| [Main baseline 29ac6a1](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52174059239) | 7,410 / 32 | 7,410 / 32 |
| [Intermediate 5b476ba](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52174820268) | 7,431 / 27 | 7,431 / 27 |
| [Combined da17e63](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52176965284) | 7,434 / 24 | 7,434 / 24 |

The [failure comparison](gameplay-failures-da17e63.csv) lists each case reported by Vitest. Both modes had identical failures at each revision. The intermediate run introduced two Festival failures. #5652 restores the simulation action and separates the read-only server forecast from price and availability. Neither failure recurred on the combined run. All 24 remaining cases were present at baseline.

Both modes passed production build, configured lint, typecheck, route checks and Chromium entry checks. Isolated SQL replay passed. On da17e63 the expanded critical suite passed 675 checks in 90 files per mode. The combined revision includes #5652 and the regression manifest. The earlier merged code with this manifest also passed 675 checks per mode.

| Change | Focused verification per mode | Still to verify on staging |
| --- | --- | --- |
| #5648 Teaching preview | 41 checks covering production mapping, thresholds and blocked rewards | Compare preview with settled XP and maintenance |
| #5649, #5650, #5652 Festival planning | 46 checks including zero demand, stale drafts, explicit discard, UTC dates and launch controls | Race two owners, reopen the edition and verify final receipts |
| #5651 Mobile room access | 26 checks plus 28 isolated Chromium grid layouts across four widths | Deliver messages between two accounts, switch profiles and check badge visibility |

Release remains blocked. Outstanding failures include food wellness, balance, recording and practice contracts, festival commerce and lifecycle, and migration checks. The TV studio geometry test counts 394 meshes against a limit below 45. Preserve moving camera and presenter groups when investigating batching. No isolated authenticated staging accounts were available. First release through live performance, economic reconciliation, paid entitlements and cross-character delivery still need live verification. Keep production unchanged.

## Recovery and chat follow-up

| Revision | Legacy passed / failed | V2 passed / failed | Typecheck | Production builds and browser entry |
| --- | --- | --- | --- | --- |
| b97bf0e | 7,360 / 34 | 7,360 / 34 | Failed | Passed |
| d3ab440 | 7,369 / 33 | 7,369 / 33 | Passed | Passed |

The [case comparison](gameplay-failures-d3ab440.csv) shows matching failures across modes. The candidate passed configured lint and isolated SQL replay. The remaining 33 failures include balance, festivals, migration replay and recording checks. The chat layout case recovered. The test inventory also grew by eight cases. Keep production on legacy.

[Baseline b97bf0e](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52156986875) had 7,360 passes and 34 failures per mode. Both builds and Chromium entry checks passed. Typecheck failed on the chat retry UUID. The two failure lists matched. They include the 33 remaining cases in the [prior matrix](gameplay-failures-5e99fa1.csv) and one private conversation layout regression.

| Area | Change | Evidence and remaining checks |
| --- | --- | --- |
| Chat delivery | #5631 retains typed retry IDs and matches delayed receipts by sender, room, body and reply | A sibling receipt cannot clear a draft. A later matching receipt preserves new text. Verify two live clients after a dropped acknowledgement. |
| Compact desktop | #5633 fits both conversation tabs and close controls | Chromium with isolated dock classes measured 395 px of content before correction at 320 px. Both controls fit at 296, 320, 460 and 760 px after correction. Full device checks remain open. |
| Studio pass | #5635 hides stale eligibility and offers retry on failed reads | Dashboard and studio recover to a spent pass. A second redemption during selection returns to sessions. Verify the ledger and booking on staging. |
| Realtime | #5636 cancels queued offline reads and waits for a fresh subscription before showing live status | Fake timers reproduced two spurious reads. All 60 focused chat checks passed in each mode. Verify live reconnect across device sleep. |

[Candidate d3ab440](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52157931925) passed 651 critical tests in 86 files per mode locally. This candidate combined #5635 and #5636 with #5633 before the slash-command merge. On f300bb0 with #5634 included, 16 targeted checks passed per mode. On 7fb6ef9 after city and nightclub chat, the static route check passed. The interrupted local rerun was repeated after #5641 on ceddc8e. With explicit checks for each unread badge and the neutral fallback, all 651 checks passed per mode. The full-suite totals above refer only to the named earlier revisions.

## December 27 refresh

[Full integration run 52150383660](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/52150383660) on 5e99fa1 (#5620) passed typecheck, configured lint, production builds and fixture Chromium entry in each mode. The separate isolated SQL replay passed. The [same 43 cases](gameplay-failures-5e99fa1.csv) failed in both modes. This result blocks release.

| VITE_UI_V2_ENABLED | Passed | Failed | Failed files | Critical checks |
| --- | ---: | ---: | ---: | ---: |
| false | 7,321 | 43 | 36 | 579/579 |
| true | 7,321 | 43 | 36 | 579/579 |

The critical checks are a subset measured separately. On 33c8f3e, after #5621–5627, eight suites covering ten earlier failures passed 59 tests per mode. These exercise time away, skill imports and maintenance, messaging and programme continuity. The other 33 cases remain unverified on that revision. Do not subtract focused results from the historical totals. See the [release register](release-blockers-2026-12-27.md) for migration risks.

The expanded gate on 33c8f3e passed **638 of 638 tests in both modes** across 82 files, including all eight follow-up suites.

## Earlier evidence

- [Baseline ae82749](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51419338552) passed route checks, baseline lint, production builds and Chromium entry checks with both flag values. Typecheck failed. [Refresh 2af4a44](https://github.com/fowlerontherun/rockmundo-genesis-project/actions/runs/51419961541) includes #5592–5594. Keep full-suite results separate from focused tests.
- On the initial checkout, 362 native tests passed locally. The selected 43 files passed 255 checks per mode. The expanded [journey manifest](../../../src/testing/critical-journeys.json) includes those files, Stagecraft and the live rig regressions. Run `npm run test:critical-journeys -- --maxWorkers=2` separately with VITE_UI_V2_ENABLED=false and true and the local backend settings in the integration workflow.
- The 63c049f plus #5597 candidate passed local typecheck and 578 critical tests per mode. Both local production builds succeeded during development.

## Journey coverage

Only the browser entry checks use Playwright. The remaining rows describe automated component, logic, contract or database coverage. No isolated staging session was supplied. Every last-column scenario remains open.

| Player journey | Evidence in both modes | Remaining authenticated check |
| --- | --- | --- |
| Register, recover session, create character, resume onboarding | Auth forms, profile RPC, next action | Verify email and recover after closing mid-creation |
| Write, save and rehearse a first song | Schedule, completion, starter rewards, rehearsal brief | Reload between save and rehearsal and verify one reward |
| Record, publish commercially and stream | Studio shortcut, workflow, release finance and stream ownership | Follow one recording through distribution and reconcile its first payout |
| Arrange a set and perform | Role changes, vocals plus keys, packing and handovers, gig events and consequences | Confirm booking credits, equipment ownership and replay after reconnect |
| Tour and attend a festival | Tour presentation, local slots, attendee recap, owner draft conflicts and saved ticket demand | Book travel, cross midnight, check in and verify settlement |
| Education, skills and employment | Teaching eligibility and preview, day boundary, skill caps, practice errors, shift identity and settlement guards | Interrupt a course and shift and verify a single award |
| Relationships and pets | Affinity and management panel | Check consent across accounts and care after switching character |
| Inventory, equipment and crafting | Material filters, component requirements, design submission and gear fit | Check stock debit, crafted ownership and equip after reload |
| Banking, tax, royalties and company management | Personal banking, tax amounts, income classification and accounting authority | Trace gross to net, bank and company entries, retry and reconcile balances |
| VIP, subscriptions, permissions and isolation | Membership window, role permissions, profile-scoped preferences and notifications | Renew across expiry and switch sibling characters during an in-flight request |
| Inbox, messages, social feeds and realtime | Mobile shortcut grid, notification durability, chat links, sharing and invite listeners | Verify private delivery, feed visibility and deduplication on two clients |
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
