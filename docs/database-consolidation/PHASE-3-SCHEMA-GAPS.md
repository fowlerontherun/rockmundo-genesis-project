# Phase 3 — targeted live schema reconciliation and replay blocker

Audited 18 latest unmatched migration files (including four already sampled in phase 2). Compared 16 CREATE FUNCTION definitions across 15 distinct signatures; 10 definition occurrences exist and 6 are absent (one absent signature is repeated). Seven present bodies match after trimming outer whitespace; three differ, including the previously reviewed ticket breakdown layout. Two present RPC bodies require substantive review (brand discovery and band appearances). Dynamic DO patches were checked using explicit source markers; absence of a marker is not proof of absent equivalent behavior.

The checked-in SQL returns only object identities and booleans. It is read-only. The adjacent evidence JSON records the direct live result, not a deployment instruction.

## Release blocker register

| ID | Severity | Evidence | Required reconciliation |
| --- | --- | --- | --- |
| DB-C01 | P0 clean install | GitHub SQL release gate run 52149384992 / job 161256486036 fails at 20260722102540_b1796c0a-adea-432b-8880-ed3e37b89a2c.sql statement 2, SQLSTATE 42703; earlier banking schema has no profile_id. Live production has NOT NULL uuid profile_id and valid idx_bank_accounts_profile. | Reconcile competing ledger-linked and character-scoped banking contracts in an isolated restore. Do not add dummy columns or restore insecure historical client-write grants. The final baseline must use the reviewed canonical design. |
| DB-C02 | P1 | sponsor role column, slot enforcement function/trigger, readiness view, main-sponsor launch helper/trigger and add prospect RPC absent | Compare current automatic NPC sponsor authority and canonical brand APIs; stage a forward-only sponsor reconciliation with role/permission/concurrency tests. |
| DB-C03 | P0 financial release | simplified artist payout table/helper and premature rerun archive/helper absent; owner result receipt markers absent | Validate current settlement and ledger model, idempotency, RLS and correction authority in staging; never replay historical financial compensation or rerun live festival records as part of baseline. |
| DB-C04 | P1 | public history/date and booked-before-filler patch markers not all present; readiness date blocker marker present | Compare actual current routine logic and later replacements; exercise timezone, completed-edition and slot-order tests before declaring missing effects. |
| DB-C05 | P1 | brand discovery and band appearance routine bodies differ | Review definitions, signatures, ACLs and caller compatibility against main. |

The CI log confirms a clean-install failure; it is not evidence of a live outage. No production schema or data changes made. Do not apply the old banking migration to production. The classifier now reports only object presence, separates tables from views, and retains missing objects despite speculative later-drop hints. The legacy name-only heuristic still cannot prove schema identity or recognize every SQL construct. Run full definition and DML review before deletion.

Next release gate: resolve the above blockers in a disposable target, export with native pg_dump, reconcile managed overlays and approved seeds, then prove fresh install and schema parity. No creation script or migration removal yet.
