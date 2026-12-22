# Phase 20 isolated PostgreSQL checks

Run `npm ci --prefix scripts/phase20-replay` then `npm test --prefix scripts/phase20-replay`. No database URL is accepted. The fixtures use in-memory PGlite and synthetic identities. Nothing in this directory is in the Supabase deployment path.

* The first check uses canonical bank and savings table DDL. It requires the unmodified July 22 facade to fail with 42703. The alternative replays the complete facade against an inaccessible schema, including its grants and functions. The canonical fixture must retain its account, balance and grants. This is a collision reproducer for an isolated restore, not a change to existing migration files. Check subsequent consumers, extensions and the complete Supabase reset before adopting a new bootstrap. A forward migration alone cannot repair a failure earlier in replay.
* The second check compiles the catalogue upgrade function with stubbed dependencies and demonstrates the GBP label on a EUR balance. It changes only the projection in memory, preserves all other result fields and exercises the denial path. It does not validate deployed role policies. Verify the actual ledger currency, licence debits, fee catalogue and settlement units on an approved clone. If denominations disagree, block the affected action until reconciled. Do not infer conversion from the festival city.

Keep deployment blocked until a full empty reset and an upgrade from a sanitized clone pass with identical journal totals, owner visibility, function grants and policy checks. Never run the fixture transformations against a hosted database.

### August dependency check

Moving the July facade alone exposes a second failure. The August 27 wallet repair assumes public.bank_transactions exists (42P01). The probe installs the two August 3 finance readers and the complete August 27 repair against a private copy of the Phase 1 account and transaction DDL. It checks the opening index, the absence of public wallet triggers and operation tables, unchanged public balances, authentication rejection and schema denial for both client roles.

This validates a partial restore with empty historical profiles. It does not migrate real data, run journal reconciliation on populated accounts or install a replacement public RPC. Keep the archived clients and repair together in any separate bootstrap experiment. Check all other dependencies including August 8 band treasuries, reconcile balances by owner and currency, validate public RPC replacements and run a full Supabase reset before proposing deployment.
