# Phase 11 — Tour management and travel (initial implementation)

Refs #5455 and #5444. Baseline 883a0a4aa2d377176c1b49e4a03be49c7ecd3c3d after merged #5474. Keep the existing default-off VITE_UI_V2_ENABLED flag.

- Illustrated tour and travel overview using Phase 10 shared workspace header, compact tour cards, larger responsive details and creation dialogs.
- Existing TourRouteMap adds keyboard/click stop selection, accessible stop buttons, date and venue details, support for one valid stop and original itinerary numbering. Invalid coordinates are excluded; lines indicate sequence, not a geographic transport route. Existing WorldAtlas planning remains intact.
- Booked stop list links own-band gig details and identifies gaps only as days without a listed show, not confirmed rest/travel. Calendar-only dates use UTC display to preserve the original calendar day. Existing Tour HQ, operations, member sync, travel log and support dialogs retained.
- Compact existing tour creation wizard with progress, rest-pattern guidance and projected budget labels, no scheduling or rest logic changes. Travel comparison and booking dialogs denser, upcoming travel, concierge/reminders and accommodation management remain available through existing components.
- Recorded gig financial totals labelled separately from estimates; existing calculations unchanged. Further audit required for source coverage, missing outcome values, repeated venue capacity and whole-tour settlement accuracy.
- Three presentation tests added. No new queries, polling, RPCs, payouts or migrations.

## Validation outstanding
Run repository tests for both flag states, including tour wizard date/rest pattern, route map, tour support, travel/booking, character isolation, financial accuracy and mobile navigation. App typecheck, lint, both builds, real desktop/mobile screenshots, authenticated creation/edit/cancellation/transport/accommodation, travel conflicts, timezone handling and VIP/non-VIP permission checks. Historical CI unit and SQL migration failures remain release blockers. No separate Quick Tour wizard was found by component name on main; this PR adapts the existing TourWizard rather than creating another booking implementation. Full integration and detailed itinerary/travel-day visual refinement remain open. No installed checkout or authenticated staging was available; no local app tests or screenshots executed. Keep draft until review.

## Follow-up validation and layout
- Keep the route and booked itinerary above the longer operations panel in UI V2, without mounting a second stats/operations component. Legacy order retained.
- Copied the committed tourPresentation helper to a temporary directory, compiled it with global tsc --strict --target es2021 --module commonjs, and ran 13 Node assertions in each of Europe/London, America/Los_Angeles and Pacific/Auckland (39 assertions passed). This validates pure date/coordinate/gap presentation only, not repository Vitest or the app build.
- Phase 10 final head c0625be main CI 50856503085 passed typecheck, lint and all four new presentation tests; Phase 9 final head 5c51f41 passed all five production tests. Phase 10 reported 119 failed test files / 1076 passed, 201 failed tests / 6682 passed. Phase 9 reported 119 failed files / 1075 passed, 201 failed tests / 6678 passed. Compared log FAIL entries: the same 206 distinct entries including suite-level failures in both runs. Finance, gig SQL and other release gates still failed; investigate independently. These are baseline evidence, not validation of Phase 11.
