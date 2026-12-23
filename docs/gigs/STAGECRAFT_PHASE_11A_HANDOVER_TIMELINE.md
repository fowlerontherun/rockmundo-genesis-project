# Stagecraft Phase 11A – bounded instrument-change timeline

Tracking #5550. Phase 10A #5589 merged.

## Delivered
- Versioned deterministic instrument cue contract using explicit committed-window inputs, resolved canonical gear identity and supplied timing.
- Portable collect/deliver, stationary release/move, and role-only changes. All releases precede acquisition; same physical instrument and same role needs no cue. A window with unknown equipment, invalid input or insufficient time emits no partial sequence and does not extend the show.
- Pure stage occupancy and active-cue reconstruction by replay position, including backward seeks. This is an internal foundation, not yet consumed by the production viewer.
- Personal manifest preview uses the current character's resolved gear type and existing default live transition duration (45 seconds); handling timings are illustrative, not crew capacity or booked windows. No transitions inferred across invalid plans, non-song rows or encore breaks. Other musicians' equipment remains unverified.
- Eleven focused tests added, not executed.

## Phase 11B activation
The existing server-owned gig_live_sessions/gig_live_segments timeline already reserves intro, transition and encore windows. Use actual immutable gig occurrence IDs (not a template's row IDs), authorized resolved loadouts, final attendance, available crew and actual segment boundaries before persisting cue schedules. Reconcile the presentation/replay clock with the authoritative segment clock; never infer absolute replay timing from the UI preview. Validate cross-source equipment aliases, handling mode, simultaneous occupancy, replacements, crew capacity, skipped songs and encore decisions. Persist versioned immutable cues in the server-generated replay, with matching event schema/checksum/validation and legacy fallback. Keep active/completed segments immutable and do not regenerate past events on reconnect. Insufficient time should use the existing safe continuation/fallback mechanism rather than cancelling a gig or extending a curfew. No production database, booking, renderer, XP, gear wear or crew scheduling changes in this PR.
