# Mobile Companion Phase 1 — Daily check-in and communication

The mobile experience remains a **companion to desktop RockMundo**. It does not
add songwriting, tour/finance management, music production or other desktop-only
gameplay. Existing permission and server-authoritative reward rules are reused.

## Scope

- Schedule: a seven-day selector on the existing character schedule, fetching
  only the selected day to avoid seven simultaneous rounds of gig/travel/course
  queries. The usual per-source data-unavailable warnings remain visible.
- Recent results: connect the existing read-only `MobileOutcomes` component to
  the active character's existing activity feed, with a refresh action.
- Friends: fix the unreachable private-conversation destination by mounting
  `DirectMessageThread` within an authenticated, accepted-friend-only mobile
  route. Return to the Friends chat tab after closing the conversation.
- Share: replace the quick-action link to desktop Share Studio with a lightweight
  native-share/copy-link mobile screen. Advanced artwork creation stays desktop.
- Feedback: provide a short mobile report form using the existing `bug_reports`
  table and admin queue; only the selected area, report text, account ID, browser
  and viewport are written. No separate feedback backend or reward grant.

## Preserved constraints

- Main mobile navigation remains Schedule / Inbox / Chat / XP-AP / Education;
  results, sharing and feedback are secondary destinations.
- Existing festival ticket and check-in flows continue to use the shared
  `PublicFestivalPage` and its server-side permission checks, per `AGENTS.md`.
  Festival financial actions are not expanded or altered in this phase.
- No database migration, data backfill, new economy reward or desktop route
  removal is required.

## Validation and follow-up

- Focused Vitest tests cover the mobile route map, conversation friend gate,
  selected schedule day, feedback submission and navigation labels.
- Check mobile chat with a real authenticated account and friend, mobile
  feedback delivery to the admin report queue, seven-day schedules containing
  gigs/travel/university, and native share on Android/iOS before release.
- Phase 2: user-controlled, opt-in notification reminders for activities,
  course completions and chat replies; privacy/quiet-hours controls.
- Phase 3: lightweight band/gig read-only snapshot and shareable milestones.

Do not mark physical-device or authenticated production tests complete based
on local mocked/unit tests alone.
