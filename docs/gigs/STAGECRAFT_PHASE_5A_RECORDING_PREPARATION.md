# Stagecraft Phase 5A – recording arrangement preparation

Tracking #5550; Phase 4B PR #5572 merged. Its SQL candidate remains review-only, not a deployed migration.

The existing recording SessionConfigurator exposes an optional arrangement planner for non-starter sessions with a resolved active character. It reads the active band's roster and manager permission, offers studio overdubs or acoustic/live-compatible roles, imports device or shared revisions only if song ownership scope matches the recording context, and reports missing/changed roles. Solo artists can plan catalogue instruments and vocals. The planner does not create credits or confirm attendance. Shared revisions are imported explicitly; edits are clearly labelled and can be saved locally. A missing cloud RPC never prevents the existing booking. The starter pass flow is unchanged.

Six Vitest cases cover variant selection, ownership scope, multiple studio parts, revision provenance, unavailable musicians and stale roles. They have not been executed in this environment.

## Phase 5B authoritative integration gate

1. Validate and deploy Phase 4B on an isolated DB before enabling booking-bound arrangements.
2. Review confirm_recording_session_atomic and its idempotency signature, payment/slot locks and existing booked_profile_ids. Persist a server-validated immutable arrangement snapshot in the same transaction as successful booking, including source revision and resolved performer IDs. Do not add a separate post-payment write.
3. Confirm consent and schedule availability; if a member is skipped, return explicit revised parts and require confirmation. Reject stale or cross-scope revisions; preserve existing repair/idempotency behavior. Handle acoustic and remix semantics, repertoire ownership, session musicians and solo/starter flows without silently changing old recordings.
4. Completion worker consumes confirmed snapshot only and awards actual credits/XP idempotently. Keep legacy fallback for sessions without a snapshot. VIP physical instrument selection follows separately.
5. Run permission, concurrent save, idempotency, cancellation, cost, attendance, completion and UI tests before release.

No live database changes, booking payload changes, scoring or XP changes in Phase 5A. Planning is explicitly not a binding recording selection.
