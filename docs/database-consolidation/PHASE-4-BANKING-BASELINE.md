# Phase 4 — banking baseline slice and final assembly

Production is profile-owned banking, not the alternative Phase 7 provider/loan schema: bank_accounts has profile_id and lacks linked_finance_account_id; banking_providers and loan_contracts do not exist. The current banking RPCs use the profile-owned ledger. Do not change old migration order merely to make CI green; that would not reproduce production.

The catalogue-generated `supabase/baseline-candidates/character-banking-tables.sql` is the first concrete DDL slice for the creation baseline. It includes four tables, columns/defaults, eleven constraints, six secondary indexes and RLS enablement. It deliberately denies client table access and does not include routines, existing policies, triggers or ACL restoration; it is not a complete banking install or a production patch. Existing production ACLs are recorded separately for review. PostgreSQL 17 MAINTAIN grants on banking tables and broad anon/authenticated grants on savings_goals (including TRUNCATE, which RLS does not protect) require explicit security review before final baseline approval. No grants changed in production.

Additional live relation checks confirm festival_sponsor_contracts, festival_sponsorship_packages, festival_sponsorship_plans and festival_sponsor_prospects do not exist. The missing sponsor slot DDL cannot be applied in isolation.

## Single script assembly

Use the native schema extraction and independently reviewed prerequisite, pre-data, reference-data, post-data and managed-overlay files. Each component must be individually reviewed (including secret scan and dependency ordering) and hashed. Use the assembler with a protected local manifest:

    node scripts/supabase/assemble-database-creation.mjs /secure/reviewed-manifest.json /secure/database-creation.sql

Manifest format: `{"format":1,"purpose":"isolated-clean-install","parts":[{"kind":"prerequisites","path":"prerequisites.sql","sha256":"<64 hex characters>"},...]}`. Include all five components in order; an intentionally absent part needs an explicit reviewed comment. Component paths are relative to the manifest directory. The output cannot overwrite an existing file. The assembler does not connect to or modify a database; its psql command check is only a sanity check, not a secret scan or general SQL safety guarantee. The generated file is a candidate until restored on a disposable Supabase database and compared against the reconciled source catalogue. Do not publish raw dump files or production-specific commands.

The native database connection, full dump, reference seed/managed overlays and isolated restore remain unavailable. No historical SQL removed and no production DDL/DML applied. The first slice is not to be concatenated with a dump that creates the same tables.
