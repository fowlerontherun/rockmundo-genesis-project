# Phase 6 — initial real reference-data baseline

PR #5645 merged. The existing supabase/seed/skills_seed.sql inserts into public.skills, whereas the production table used here is public.skill_definitions. They cannot be assumed interchangeable.

Direct live catalogue checks on 2026-12-28:
- cities: 180 rows, 180 distinct names, no missing coordinates, 114 inbound foreign-key constraints.
- skill_definitions: 590 rows, 590 distinct slugs, 6 inbound foreign-key constraints.
- Neither has outbound foreign keys. Existing public SELECT policies allow reads of these catalogues.
- Explicit columns only; all stable UUIDs, timestamps, geographic attributes, skill descriptions, JSON tier caps/aliases/prerequisites preserved. Basic credential/URL/email pattern screening of exported values passed. This is not a general secret scan. Before/after fingerprints matched; not a transactionally shared snapshot.

Actual data component: supabase/baseline-candidates/reference-cities-skills.sql. Only apply to empty isolated baseline tables between native pre-data and post-data sections. No conflict updates, no delete, no auth/player/financial records. It intentionally refuses populated tables. Assemble inside the reviewed installer transaction where supported; do not use as a production seed or combine with another city/skill seed. Existing IDs are preserved to satisfy future reference dependencies. The two tables have user-defined triggers in production (one and two respectively); use the pre/post ordering so those do not run during initial population.

Run scripts/supabase/check-reference-catalogues.sql read-only on the source and restored target, compare row counts, unique keys and full data fingerprints with the evidence JSON. Source and restore must be refreshed from the same reviewed snapshot; the receipt is point-in-time evidence. SQL extraction ran successfully. No isolated restore ran. Remaining catalogue tables, dependencies and storage/cron overlays must still be reviewed. The complete baseline and historical migration deletion remain blocked.

Do not assume historical seeds in supabase/seed or supabase/seeds are authoritative: the latter contains a festival test fixture. Do not import fixtures into the creation baseline.
