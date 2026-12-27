# RockMundo database consolidation — release gate

Status: **audit phase only; do not delete or rebaseline migrations yet.**

On 2026-12-27 the live production Supabase database reported PostgreSQL 17.6 and 1,957 migration history rows. The pinned repository tree contains 2,445 SQL files, 2,422 unique version identifiers, 22 duplicated version identifiers, and 16,233,045 bytes. Only 543 distinct version identifiers match production; 1,879 repository identifiers and 1,414 live identifiers have no matching counterpart. These are identity comparisons, not evidence that changes are absent or applied. The adjacent JSON manifest contains every repository migration filename and Git blob SHA, its history match flag, and the live-only versions.

Production census: 1,242 public tables (all RLS-enabled), 2,231 public routines, 3,192 public indexes, 1,910 public policies, 579 public triggers, 14 public views, 130 cron jobs, 23 storage buckets, 22 publication-table entries and 8 extensions. Additional private application schemas exist.

## Candidate export

From a trusted workstation with PostgreSQL 17+ client tools, configure a libpq service named rockmundo-readonly for the verified source using read-only credentials with catalogue and dump visibility, TLS verification and a protected password file. Do not use a repository secret or put a password in shell arguments.

    PGSERVICE=rockmundo-readonly bash scripts/supabase/export-consolidation-candidate.sh /secure/rockmundo-candidate

The export writes outside the checkout, compares migration fingerprints using the existing repository classifier, captures a definition-level catalogue and produces an application-schema-only pg_dump. The before/after catalogue comparison detects many concurrent changes but is not an atomic shared snapshot; freeze schema changes for the final export. The classifier is a heuristic: it does not establish equivalence for ALTER, DML, overloads, renamed or superseded objects. The catalogue hashes are evidence for comparison, not replacement DDL, and do not cover every possible PostgreSQL object.

## Mandatory cutover criteria

1. Review all classifier results and historical DML, grants, ALTERs, dynamic SQL, one-time backfills and conflicting versions. Classify each as present/equivalent, superseded, environment-specific, reference-data seed, or genuinely missing. Reconcile genuinely missing changes using reviewed forward-only patches against staging before production. Never infer missing changes from version mismatch alone.
2. Generate a final dependency-ordered baseline from the reconciled source using native dump tooling. Include extension prerequisites, application-owned schemas, types, policies, owners/grants/default privileges, custom auth/storage/realtime overlays and publication membership. Compare provider-managed schemas against an unmodified target and retain only application-owned customization. Resolve target role and extension differences. Do not copy managed schema internals.
3. Add allowlisted, reviewed reference/catalogue data (cities, skills, items, etc.) and safe bucket definitions. Never copy player data, auth records, private storage objects, financial transactions or Vault secrets. Cron commands must be individually reviewed and parameterised; jobs remain disabled until explicitly activated for the target. Never reuse production URLs or secrets in staging. Review any literal credentials in routine bodies; keep candidate files out of Git pending secret scan.
4. Install the single final `supabase/database-creation.sql` on a fresh isolated Supabase environment. Verify catalogue equivalence after excluding documented managed differences, review schema definitions and seeds, regenerate TypeScript types, run full SQL, application, permission and gameplay tests. Test installation twice on independent clean targets; no production reset.
5. Update CI, migration-specific tests, setup docs, Supabase deployment and Lovable workflows to use the new baseline for fresh installations; existing installations must never execute the baseline. Preserve an immutable pre-cutover Git tag and backup/PITR. Only remove the 2,445 migration files after all gates pass. Retain historical production migration ledger unchanged unless a separately reviewed deployment compatibility plan explicitly requires otherwise. Future changes still need versioned forward-only upgrades and a regenerated baseline.

## Open blockers

- No direct pg_dump connection or isolated restore environment was available in the connector audit session. The candidate export has not been run.
- No production DDL or DML was performed. No historical SQL was deleted. No version rows were changed.
- The per-file identity inventory is complete, but content-level review and baseline validation are outstanding.
