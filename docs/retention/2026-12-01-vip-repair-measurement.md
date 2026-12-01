# VIP recovery: seven-day measurement

## Baseline (1 December 2026, 19:14 UTC)

- Registered accounts: 335 (excludes deleted and anonymous accounts).
- Tracked active accounts across the last seven UTC dates: 8. Tracking began 30 November at 13:08 UTC, so this is incomplete coverage, not a mature weekly retention rate.
- Courtesy-repair cohort: 82 accounts; 35 received an extension and 47 already had 30 or more days.
- Since the courtesy repair: zero observed returning accounts, restoration-notice reads, newly created recording sessions, weekly feedback submissions, World Chat posters or Stripe-linked paid starts.

## Repeatable report

Run [vip-repair-seven-day-report.sql](vip-repair-seven-day-report.sql) using the trusted production operator connection. It is SELECT-only and returns a single aggregate row. Do not expose it to a browser or public RPC. The fixed observation window starts at the account's courtesy audit timestamp and ends seven days later (8 December 2026 at 15:30 UTC for the initial cohort). Review after the window closes.

## Interpret the results

- Return counts are a lower bound: first-open-per-UTC-day tracking cannot identify a second open on the same day if the first occurred before repair.
- Notice reads only count reads after the courtesy repair; they do not prove that a player saw the notice or was persuaded by it.
- Recording-session creation is an observable gameplay proxy, not proof of successful recording or exclusive VIP use.
- Paid starts are Stripe-linked database records, not settled payments; reconcile separately before reporting revenue.
- Milestones overlap. Do not sum them, infer causality, or compare the incomplete seven-day activity total directly with a fully measured week.
- No new collection, emails, messages, discounts or entitlement changes are necessary for this report.

## Next decision

After the seven-day window, compare the observed return share (returning accounts / 82), feedback, actual recording activity and social participation against this baseline. If returns remain low, prioritize a low-friction new-player experience and consent-based reactivation over additional VIP prompts. If players return but do not use gameplay features, investigate the first recording and release journey. If paid starts occur, verify settled payments separately.

The existing admin analytics dashboard remains the source for general account retention; this operator report is a bounded incident-cohort measurement, not a new admin UI.
