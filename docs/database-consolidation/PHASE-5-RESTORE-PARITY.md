# Phase 5 — full baseline extraction and restore parity

Previous PR #5638 merged. This change makes the native export produce a private custom schema archive, archive TOC and dependency-ordered pre/post-data SQL components. The exporter still verifies before/after catalogue equality and never uploads or commits dump contents. Native pg_dump and pg_restore need a trusted direct connection and PostgreSQL 17+ client binaries. Review provider-managed public schema creation, extension ordering and target ownership before assembly. The archive is not an install-ready script.

Extended the catalogue with ordered enum labels, domain definitions, sequence configuration/ownership (not current sequence values), publication settings and partition metadata. Current live aggregate query succeeded across 31029 catalogue entries, including 58 enums, 4 sequences and 2 publication definitions. Domain/partition categories are empty on the current source. The aggregate fingerprint file is a historical receipt, not a substitute for the full fresh private snapshot. Other object classes and differences still require manual review.

## Restore gate

After applying the independently reviewed single script to an isolated Supabase target, run:

    PGSERVICE=rockmundo-disposable bash scripts/supabase/verify-consolidation-restore.sh /secure/rockmundo-candidate/catalog-before.json /secure/restore-report

The verifier only reads the target. Source and target snapshots must use the same catalogue query and pg_catalog search path. The comparator fails on every missing, extra or changed object, duplicate identity, empty snapshot, or unused exception. Target-specific exceptions require exact source/target SHA-256 detail hashes (null for absent), object kind/identity, review reference and reason. Do not waive whole managed schemas. The gate is necessary but not sufficient: data, routine behavior, roles, secrets, external integrations and gameplay require independent tests. Node regression tests added; not yet run in this session.

## Banking grant correction

Live read-only checks confirmed savings_goals has effective TRUNCATE and MAINTAIN for anon and authenticated; bank_accounts/bank_transactions have authenticated MAINTAIN. RLS does not protect table-wide TRUNCATE. The manual-only repair revokes only those two non-gameplay privileges across the four banking tables and verifies inherited grants are not still effective, transactionally. It does not revoke normal SELECT/INSERT/UPDATE/DELETE or modify player records. Broader savings-goal DML and account-vs-character policy isolation remain separate review items. No production changes have been made; the proposal is not automatically executed.

## Remaining blockers

No native authenticated connection or disposable database available in the connector session. No raw schema dump, isolated restore, reference-data review or final script yet. The 2,445 historical files remain intact; don't remove them until full parity and release tests pass.
