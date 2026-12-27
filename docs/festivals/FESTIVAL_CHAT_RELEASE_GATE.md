# Festival text chat — release gate

Status: draft implementation. Do not merge or deploy until database reconciliation and staging tests pass.

The client uses the canonical attendee read API, then the existing social_active_room_access check before mounting room history or writes. On the existing backend festival keys are rejected. Festival Mode must include this entry because it replaces the ordinary desktop/mobile shell during attendance.

The SQL candidate at supabase/reconciliation/festival/festival_chat_room_access.candidate.sql is intentionally not a migration and has not been applied. Coordinate with the database consolidation programme; compare actual deployed function definitions, constraint names, ownership/grants, room policies and triggers before incorporating it in the reconciled baseline or a reviewed forward change. Never edit previously applied migrations. Verify the edition status vocabulary and date/time rules against the canonical lifecycle. Check that the new interaction trigger rolls back all associated side effects.

Required isolated staging checks:
- Attending character with used matching admission and valid city-local event window can read/post in its own edition; another checked-in attendee receives messages.
- No access for anon, ticketed-only, ready-to-check-in, refunded, cancelled, left-early, completed, wrong-city, wrong-edition, other active character or expired event.
- Malformed UUID and arbitrary room keys deny without exposing data.
- Direct table writes remain denied; posting RPC rejects forged actor/profile; reports and block/mute filtering are tested under both block directions.
- No festival interaction can award XP or modify relationships through the room API.
- Confirm existing city, club and scene read/write/report behavior unchanged, including ended scenes.
- Confirm Realtime publication and RLS behavior, access revocation, cached history isolation, mobile keyboard/scroll behavior and Festival Mode exit.
- Run database advisors, SQL release gate, migration replay/reconciled baseline gate, frontend tests and build.

Organiser announcements, performer access without attendee check-in, stage-specific conversations, and ordinary venue chat are separate features. Do not assume the legacy festival presence table provides authority.
