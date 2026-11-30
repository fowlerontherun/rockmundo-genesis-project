# Mobile companion — daily briefing

The four-tile **Today at a glance** section is a read-only summary above the
existing seven-day schedule. It is a quick check-in for the active character,
not a new progression, booking or communication subsystem.

| Tile | Existing source | Destination |
| --- | --- | --- |
| Next up | Today's merged character schedule | Today's schedule |
| Inbox | Unified character-scoped inbox and persisted notifications | `/mobile/inbox` |
| Learning | Already-loaded character skill progress, using the shared level-progress calculation | `/mobile/education?tab=overview` |
| Latest outcome | Already-loaded character activity feed | `/mobile/results` |

The briefing is always about **today**, even when the player browses another
day in the seven-day schedule. Only today's schedule and the selected day are
queried; this avoids fetching all seven days and keeps the old per-source
schedule warnings. The next-activity tile excludes completed, expired and
date-only placeholders. An incomplete source never becomes a confident
"free day" claim.

Other tiles reuse the existing data providers, including their character
ownership filters and errors. The skill and activity-feed tiles are gated on
the GameData profile matching the active character, so stale results cannot
appear during a switch. No new database tables, policies, API privileges,
reward grants or desktop gameplay actions are introduced.

## Release QA

1. Open mobile on a small screen; confirm four concise tiles, readable labels,
   keyboard/touch navigation and the existing daily stipend and schedule below.
2. Browse a future day. The briefing stays on today's events; tapping **Next up**
   returns the seven-day selector to today.
3. Switch characters and accounts. Verify no prior-character learning or
   activity-feed text appears during loading; inbox unread counts remain scoped.
4. Test no activities, completed-only days, a currently running activity,
   date-only festival appearances, and an unavailable schedule source.
5. Test failed or partial inbox/learning queries; do not present missing
   records as an empty inbox or certain progress.
6. Check festival timezone labels and local midnight rollover in an authenticated
   staging session. Mocked tests and a production build do not replace this.
