# Adaptive NPC music industry
Goal: 200 persistent autonomous artists filling gaps in human gameplay. Do not count NPCs as humans.
## Phase 1
Pure weekly activity policy, no production side effects. Default targets 160 gigs (including tour dates), 24 singles, 5 tour announcements, 3 albums per week. Scale by genuine daily active humans; subtract existing commitments, never cancel them. Counts are proposed and configurable.
## Next phases
1. Audit existing NPC identities, gig/release lifecycle, chart scoring, finance and cron authority. Create stable catalogue with provenance, genre, home country, regional popularity, career phase, cooldowns and rights status; seed only approved names, no real recordings or artwork. Source a dated global top-200 snapshot using permitted data. Use fictional fallback until rights review.
2. Measure distinct genuine accounts with meaningful gameplay over 24h/7d/30d; exclude staff/test/bots. Smooth demand and allocate global budgets across country/city/genre by unmet demand, not independently duplicating global targets. Pause on stale telemetry. Reserve human venue capacity.
3. Persist idempotent weekly planning jobs with transaction locking, dry-run mode, feature flag off by default, bounded catch-up and per-artist cooldowns. Tour dates consume gig budget; enforce travel and venue availability; no conflicting bookings.
4. Integrate canonical release, gig, tour and chart lifecycles; simulate regional demand with the same chart scoring rules, cap NPC aggregate demand, never guarantee chart ranks. Keep financial flows balanced and separate from player balances; no fake player accounts or rewards.
5. Add clearly labelled simulated artist pages, news, festival acts and opt-in human support opportunities. No fake real-world announcements or endorsement.
6. Admin controls, logs, metrics, pause and rollback; preserve commitments. Validate 30/90-day scenarios with zero, low, high and rapidly changing human activity; verify retry idempotency, chart fairness, venue access, tax/finance and gig completion. Canary before rollout.
## Release gate
No live scheduling before telemetry, rights, canonical lifecycle, database migration and economy verification. Existing festival NPC records are not automatically equivalent to bookable canonical artists.
