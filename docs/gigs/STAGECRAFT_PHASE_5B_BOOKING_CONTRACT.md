# Stagecraft Phase 5B – booking snapshot contract

Tracking #5550. Phase 5A (#5578) merged.

## Live schema audit
Read-only production query confirmed that confirm_recording_session_atomic is present, while get_stagecraft_arrangement and stagecraft_private.arrangement_revisions are absent. Phase 4B (#5572) is a merged review candidate, not deployed storage.

## Booking audit
- atomicBookingClient calls the existing 13-argument booking authority. The ownership wrapper delegates to the unchecked implementation, which locks the band/studio, debits funds and inserts the session/payment records.
- useRecordingDataAtomic computes a stable funding idempotency key and checks conflicts. Its booked_profile_ids are currently client-projected for diary/notification repair after payment, not an authoritative consent or recording-parts snapshot.
- Never add a second write after payment to bind a draft to the session. Never append arrangement content to the existing funding key in a way that permits a second payment for the same booking.
- Keep starter-pass booking, legacy bookings and retry behavior intact.

## This change
Defines a pure, unconnected booking arrangement request and snapshot contract, with strict role validation, locked shared revision verification, modified-draft provenance handling, booked and consented performer checks, and copied frozen data. Rejects touring fallback identities until actual session musician authority exists. Six tests added, not run. No changes to the live booking caller, prices, DB or completion worker.

## Remaining implementation gate
Deploy and verify Phase 4B in isolation first. Establish server-authoritative booked performer and consent records, and introduce an atomic arrangement-aware booking path that commits payment, session and an immutable private snapshot together. Revalidate scope, revision, roles, scheduling, consent and actual performers on the server. Same-key retry must return the original booking and snapshot, never attach a new draft to a historical booking; a mismatched retry must not charge or mutate. Preserve repair-only semantics. Only after transaction and access tests pass should the recording UI opt in and the completion worker consume the snapshot. Keep legacy sessions unaffected and do not equate planned parts with performed credits.
