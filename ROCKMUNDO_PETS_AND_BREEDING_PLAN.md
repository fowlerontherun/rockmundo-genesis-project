# RockMundo: Animal Kingdom

Status: Phase 1 in progress. Do not mark a phase complete until its acceptance criteria are verified and merged.

## Product rules
- Optional companions, not mandatory chores. Character-level ownership; account authentication and active character authorization on every write.
- Launch dogs, cats, rabbits, guinea pigs and hamsters; expand later. Target 50 breeds, 30+ compatible crosses and 300+ original reusable visual assets.
- Proposed clock: 30 real days per animal year, reconcile with canonical game calendar before enabling aging. Species/breed-specific maturity, lifespan and gestation. Natural death memorials; inactivity alone must not kill a pet.
- Benefits are modest, bounded, non-stacking across unlimited pets. Free users get basic automation and welfare; VIP concierge can arrange travel care, not exclusive welfare.
- Welfare-first breeding: health checks, maturity, consent, capacity, recovery windows, ancestry and incompatible genetic combinations; no rarity reward for harmful traits.
- No paid generation or paid random animal rewards without explicit approval. Use owned/generated licensed art, consistent silhouettes and life-stage variants; deterministic appearance keys, cached assets and accessible fallbacks.
- Reuse character skill XP, housing, schedule, travel, company finance, notifications, achievements and mobile shell; do not create competing ledgers or schedulers.

## Ordered implementation and acceptance gates
1. Core: catalog, ownership schema, secure transactional adoption/naming, profile UI and entry point. Catalog foundation is initial substep; add RLS/authorization, housing or safe starter capacity, idempotency, concurrency and cross-character tests before enabling.
2. Artwork: original breed portraits, life stages, coat variants, asset manifest, fallback, accessibility and provenance. No live per-birth generation.
3. Care and aging: server-authoritative elapsed-time processing, health/happiness/food/bond, auto-care, natural lifespan/memorial; retries, outage and offline safety.
4. Integration: bounded happiness/recovery/creativity/fitness benefits, housing suitability, touring care, calendar and VIP/non-VIP reminders; no duplicated rewards or travel blockers.
5. Skills: Basic Animal Care, Animal Nutrition, Animal Behaviour, Dog Training, Feline Care, Small Animal Care, Animal Grooming, Animal First Aid, Animal Breeding, Animal Genetics, Veterinary Science, Animal Handling, Equine Care, Horse Riding, Exotic Animal Care, Aquarium Management. Seed canonical skills and prerequisites; courses/books/videos/mentors/practice and exactly-once XP. Defer unavailable species specializations.
6. Breeding: compatible same-species pairings, genetic inheritance, litter uniqueness, family tree, consent, capacity, gestation/cooldowns, health safeguards, deterministic rarity; test concurrency and blocked relations.
7. Economy: food, toys, vet services, boarding, shelter, market and player businesses; canonical atomic balances and ledger, market fees and anti-abuse, no uncontrolled profit.
8. Social: opt-in share cards, competitions, achievements, city events, consent and moderation. No public private owner details.
9. Mobile: companion-only quick care, feed-all, status, notifications, training and safe actions; parity and responsive tests.
10. Expansion: birds, reptiles, fish, horses and ferrets; appropriate housing, specialist skills, assets and species-specific welfare.

## Delivery
One phase at a time, possibly multiple PRs per phase. Keep the feature gated until prerequisites work. Audit existing code and database before migrations; use versioned reversible/additive changes and CI/security checks. No direct production changes without explicit authorization. Do not merge with failing relevant checks, do not bypass branch protection, and do not close issues or mark complete before verification. Record PR links, test results, blockers and next action here. Stop after phase 10.

## Phase 1 implementation record
- #4913 merged: catalogue and roadmap.
- #4914 merged: undeployed ownership/adoption SQL candidate and harness.
- #4915 merged: isolated PostgreSQL 15 workflow passed (run 47660889425); ownership, retry, privilege and capacity race checks verified against minimal fixtures. Wider finance/festival/live gig checks failed and full Supabase-schema verification remains outstanding.
- Phase 1D: read-only admin preview in Housing; five species, searchable catalogue and preliminary current-country accommodation discovery. No adoption capacity assigned, no pet writes, no availability or welfare promises. UI tests authored; CI pending.
- Next gate: full-schema isolated database validation and migration packaging, then server-side housing suitability/capacity, care safety prerequisites and gated adoption/profile UI. Keep the actual adoption feature disabled.

- #4916 merged: admin catalogue and housing discovery preview. UI CI not yet confirmed.
- Phase 1E: add full local Supabase migration-history gate on disposable hosted CI with explicit signup fixtures and existing rollback adoption harness. Keep production disabled. Gate pending; do not promote candidate to migration until reset and harness succeed.

- #4917 merged; isolated gate passed again (47661994758), full schema gate failed (47661994714) before pet SQL at existing migration 20260713130000_band_relationship_progression.sql: missing occurred_at on legacy relationship_events. Shared blocker #4918; live FK confirms character relationship ownership. No live modifications.
- Phase 1F: add candidate for explicit, trusted housing approvals and transactional revalidation of current primary property or active rental; no automatic permission from tier, no client grants. New isolated fixture and adoption tests pending CI. Full-schema validation of this additional candidate and housing-loss welfare routing remain mandatory before promotion. Adoption stays disabled.

- #4919 merged: isolated adoption and housing gate passed (47663408822); full-schema gate failed on same relationship conflict (47663408723).
- Phase 1G: historical replay repair separates band progression events into band_relationship_events and preserves existing character relationship_events; verifies distinct foreign keys, contracts and restricted writes. #4918 remains open until replay and separate live-upgrade path are verified. No live migration applied.

- Full-schema run 47664239231 passed the July relationship migration, then failed at 20260713193000_band_roles_permissions_responsibilities.sql (42P13, renamed is_active_band_member input). Preserve original target_band_id/actor_user_id names in that historical definition, with unchanged predicate. Retest pending; isolated pet gate 47664239297 passed. Other CI gates failed; do not merge yet.

- #4920 merged; latest isolated gate passed (47665328255), full-schema retest (47665328313) in progress at inspection. Historical relationship collision and band permission argument-name corrections merged; #4918 remains open pending verification and live-upgrade path.
- Phase 1H: full-schema runner now applies the housing candidate after the original adoption harness, tests that a pilot-enabled profile without explicit housing approval cannot adopt and cannot manipulate approvals, and verifies no residual pets or approvals. Positive housing and race cases remain covered by isolated PostgreSQL. Full-schema execution pending; no production writes.

- #4921 merged; isolated pet gate passed (47665641831). Full-schema retest 47665641812 was running when inspected. Earlier run 47665328313 failed at the band permission repair due to single-dollar SQL delimiters (42601), after successfully replaying the relationship table correction. Phase 1I corrects the delimiters with a named dollar tag and adds a static regression check to the full gate. Static signature/delimiter/predicate checks passed against the committed source; full replay still unverified. No production changes.

- #4922 merged. Full-schema run 47665939370 passed both the relationship ledger and band-permission migrations, then stopped at 20260714113531_40594214-1e87-4a6b-8027-f8092a773c51.sql (42P13: dismiss_company_employee return type change). Read-only live inspection confirms the deployed return type is void. Phase 1J adds a narrow exact-signature DROP without CASCADE immediately before the historical void definition; body and explicit authenticated grant preserved. Static checks passed; regression test added, full replay pending. No live writes. #4918 remains open, and pet adoption remains disabled until the full gate passes.

- #4923 merged; full-schema retest 47666870431 in progress at inspection. Phase 1K adds a third undeployed SQL candidate: secure character-scoped renaming with a stable original adoption name, preserving idempotent retries after rename; isolated and full-schema rollback tests added. No live changes. Await actual CI and migration promotion before enabling player-facing actions.

- 2026-12-06: #4924 isolated gate 47667112068 passed ownership, housing, capacity race and naming rollback tests. Full gate 47667112111 passed company dismissal repair and failed at 20260714143911_d0c6418d-6071-4612-9b82-3c39a9d8ca17.sql (42P13 removing existing requested_role default). Preserve July 10 default 'Guitar' in this historical definition only; body unchanged; static check passed and regression added. Retest pending. #4924 remains open; other CI gates also failed. No production writes or activation.

- 2026-12-07 Phase 1L: #4924 confirmed merged. Three later recruitment definitions (20260714145113, 20260716060903, 20260903204623) now retain the existing requested_role default. Compared each branch file against main and confirmed exact single-declaration changes and matching regression patterns. Latest merge workflow lookup returned no runs; full replay and new regression execution remain pending. No production changes; adoption disabled.

### Phase 1 replay repair (2026-12-09)
- CI run 48385549925 failed at 20260717120000 with SQLSTATE 42P01: canonical festival_editions did not yet exist. Recruitment migrations replayed successfully. Defer the original admin creation and forward hardening SQL until the canonical edition and stage infrastructure is present in 20260718060607; preserve migration IDs and original SQL. Existing request-ledger installations skip deferred replay. Regression coverage compares deferred bodies with originals. Full reset, security and pet harness verification remain pending; adoption stays disabled. No production DB changes.

- 2026-12-09: #4927 merged; full-schema CI 48386977114 passed the early guarded festival migrations, but stopped at 20260717170000_finance_phase4_city_economies.sql with 42P17 on the city licence index's enum-to-text cast. Proposed correction uses native enum equality and PostgreSQL 15+ NULLS NOT DISTINCT, preserving the existing company-type wildcard expression. Deferred festival installation and full pet verification still pending. No production writes.

- 2026-12-14: #4928 merged; latest full-schema run 49366840013 passed the city licence migration and stopped in 20260717181518_b88a3bda-6ca8-47fd-9424-fbd2cd539d47.sql (42703, legacy festivals.status absent). Naming candidate #4924 merged, isolated run 47672072032 passed. Phase 1M implements the My Pets and pilot adoption/rename interface, character-scoped query/RPC hooks, validation, retry identity and focused UI tests. The release lock is hard-off; admin Housing preview makes no pet requests or writes. Full schema gate, real UI test execution, deployment and housing-loss welfare fallback remain outstanding. No production changes.

- Phase 1N: #4932 merged; UI CI 49370059678 stopped at npm ci before tests (missing Lovable plugin lock entries, tracked #4933). Adds server-derived temporary-care requirement with owner-only access and automatic status recalculation on housing loss/recovery, plus My Pets status display and rollback tests. This is a safety status foundation, not actual boarding, welfare simulation, ageing or rewards. New tests pending CI; full replay still blocked by historical festival status migration. Release lock remains off; no production writes.

- 2026-12-14 Phase 1O: #4935 merged; isolated care-status gate 49370548156 passed. UI gate 49370548042 still blocked before tests by npm lock drift (#4933); full gate 49370547988 was in progress. Adds persisted free emergency boarding episodes and explicit owner reconciliation, one open episode per pet, return only with approved housing, and My Pets controls. No actual feeding/ageing processor, automatic offline reconciliation or commercial boarding yet; these remain required before activation. SQL proposal and new tests pending execution; no production writes.

- Phase 1O continuation: #4937 original head isolated boarding gate 49371097876 passed; PR remains open with UI failure and full-schema gate pending. Added service-role-only paginated offline admission RPC to same branch, covers inactive living characters and retries, caps batch at 100 and never automatically returns boarded pets. New tests pending. No scheduler installed; production remains disabled. Next: verify this head and integrate a bounded scheduled sweep only after deployment gates are satisfied.

- Phase 1P: #4937 merged, isolated offline boarding gate 49371436550 passed; full-schema 49371436450 and UI 49371436503 failed. Adds disabled-by-default, service-only scheduled boarding tick with persistent pagination, transaction overlap protection and last-run counters. Separate guarded pg_cron operational proposal for five-minute ticks; not installed or enabled. Tests cover default-off, privileges, repeat admissions, cursor wrap, 101-character sweep and stop. New SQL tests await CI. Full schema, UI dependency repair, promotion and authorization still required; no live database writes.

- Phase 1Q: #4939 merged, but isolated scheduler gate 49372128280 failed in the second test block due to a single-dollar SQL delimiter; first block passed. Corrected the pagination harness. Adds undeployed Syrian hamster starter welfare candidate: server-derived nutrition and happiness floors (60/50), free feed (8h cooldown), play (4h cooldown), capped bond (2 per action), owner authorization, and housing/boarding checks. These are provisional game balance values, not animal biology. No health damage, lifespan, XP, money, or actual automatic feeding ledger. Both SQL gates extended; tests not executed yet. UI actions and complete care simulation remain outstanding. No production writes; adoption and scheduler remain disabled.

- Phase 1R: #4940 merged; isolated gate 49372603406 passed the scheduler repair and basic welfare SQL tests. Adds My Pets daily care card with server nutrition/happiness/bond scores, gated feed/play RPCs, cooldown and boarding restrictions, honest server confirmation and periodic refresh. Invalid/missing scores disable actions, and welfare query errors do not hide owned pets. Frontend regression tests added but not run; npm lock blocker #4933 and full schema verification remain. Release lock stays off; no production writes.
