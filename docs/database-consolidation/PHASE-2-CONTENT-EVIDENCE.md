# Phase 2 — historical SQL content evidence

Production read 2026-12-27: all 1,957 ledger entries have one stored SQL body. Git blob hashes compare byte content. Newline variants strip terminal CR/LF and optionally append one LF; no internal SQL whitespace, comments or literals are normalised.

| Evidence | Files |
| --- | ---: |
| exact same version | 388 |
| exact other version | 874 |
| trailing newline same version | 52 |
| trailing newline other version | 21 |
| version only | 103 |
| no match | 1,007 |

1,335 files have historical body evidence; 1,110 require further investigation. Current schema equivalence remains unverified for every manifest row. The public report contains repository blob identifiers and matching version identifiers, not production-only fingerprints or SQL.

## Direct spot checks of four unmatched files

Checked pg_proc.prosrc with outer whitespace trimmed, exact signatures, effective anon/authenticated EXECUTE, and selected catalog objects. No jobs or functions invoked.

- 20300101010100_player_retention_tracking.sql: table, index and enabled RLS present. Both function bodies match; anon denied and authenticated EXECUTE granted.
- 20291221100000_festival_next_edition_dates_guard.sql: all three bodies match; audit constraint contains required action; expected anon/authenticated privileges match.
- 20291220112100_festival_close_expired_ticket_sales.sql: body matches, anon/authenticated denied; named five-minute schedule active. Exact job command and service-role grant remain unverified.
- 20291220112200_festival_player_ticket_sales_breakdown.sql: function and expected anon/authenticated privileges present. Observed differing lines split JSON key/value pairs across lines; full semantic equivalence and routine metadata remain unverified.

These checks do not establish complete schema, grant, data or deployment equivalence. Never replay the unmatched files en masse.

## Reproduction

Protected local exporter now includes private ledger hashes and the content evidence report. Run focused tests with:

    node --test scripts/supabase/migration-content-evidence.test.mjs

No production changes, no migration deletions, no completed creation script. Native dump, managed overlays, reference seed review, isolated restore and CI/deployment cutover remain mandatory.
