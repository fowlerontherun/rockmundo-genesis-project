# Phase 16 — World and cities (initial implementation)
Refs #5460 and #5444. Baseline 1389744b4af51435273c70a0b45f4ac3c1e7e470; production flag remains unset.

## Implementation
- Existing MapLibre atlas is moved up the opt-in world workspace; retain map runtime, scene milestones, band fame layer and accessible list. Selected destinations link to existing travel booking with destination parameter. Existing registered city/venue/office imagery; no new provider, external image costs or assets. Existing city-specific admin artwork retained.
- Compact city comparison table, searchable recorded fields, explicit unknown numeric values, active-character travel guards and existing sort/filter controls.
- City overview retains CityArtwork, public presence and governance; adds city-scoped venue/company links, local services and rehearsal rooms. Clear dependent records on reload, reject stale responses, distinguish failed directory/count reads from empty results; retain existing query count. Cultural-event metadata is not a confirmed upcoming event schedule.
- Company directory with city context, keyboard filters, loading/error distinctions; venue directory with city context, local search and booking links. Remove unverified hard-coded USD revenue display on V2 public storefronts. Existing currency labels elsewhere remain an audit item.
- City Hall and in-game election presentation, actual mayor approval (including zero), unknown vote/candidate values; no new permission paths or mutation changes. Remove illustrative cost-of-living price estimates in V2. Fame map only uses bands in active character roster. World pulse/news/treasury surfaces get opt-in headers and shared visual identity.
- Four pure presentation cases and both-flag CI workflow; no existing checks bypassed. No new polling, map costs, database migrations, pricing or simulation changes.

## Validation and blockers
Compare Phase 15 and current CI; prior phases report 201 unit failures and finance/gig SQL startup failures (missing profile_id). Validate both flag builds and tests, map pins/list keyboard and failure fallback, current vs selected city, travel and timezone, city switch/retry, company/venue deep links, permissions and actual governance/treasury transactions. Verify city normalization/legacy currency provenance, historical news/leaderboards and all city-specific local-service deep links; do not claim missing city statistics or confirmed event dates. No new city photography added; existing configured images/registered illustrative art reused.

Full installed repository and authenticated staging unavailable in this editing environment. Full app tests/builds, actual map/browser interaction and desktop/mobile screenshots (1280/1440/1920 and 390px) have not been executed locally. Keep draft/issue open, production V2 disabled until verified.

## Baseline and validation observations
- Phase 15 final main CI (50890988095) passed typecheck and lint; 201 unit tests failed / 6701 passed (119 failed files / 1082 passed). All four new business-presentation tests passed. Business crafting matrix (50890988029) passed application typecheck and production build in both modes, with 21/22 targeted tests passing in each: the same specialist-business URL summary-navigation test failed. Finance startup (50890988077) again failed with missing profile_id (SQLSTATE 42703). These failures precede Phase 16; no gates were suppressed.
- The copied committed world presentation helper compiled locally with strict TypeScript targeting ES2021 and passed 13/13 standalone Node assertions: known zero versus unavailable values, search, city ordering/non-mutation and active-band selection. This is not a repository Vitest run or full application check.
- Phase 16 workflow 50893431620 initially running; both flag jobs were in typecheck when checked. Full app tests, builds and authenticated browser screenshots remain unverified.

## Final Phase 16 CI (merged head 06d8ce5)
- CI run 50893431240 passed typecheck/lint, 201 failing tests / 6705 passing (119 failed / 1083 passed files). All four new world presentation tests passed.
- World matrix 50893431620 passed app typecheck/build in both configurations; 7/14 targeted tests passed in each. The same seven WorldEnvironment selected-character travel safety tests failed. Do not conclude actual travel safety is verified; investigate these failures separately.
- Finance startup still fails missing profile_id (42703). City Scene and gig release gates also failed. Restored missing validation-only follow-up dcea8b3 on Phase 17 branch; no Phase 16 implementation commit missing from the merged tree.
