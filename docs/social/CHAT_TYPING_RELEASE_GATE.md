# Private typing indicators — release gate

Status: deferred, not enabled by this PR. Existing online presence is a privacy-filtered recent heartbeat, not a typing state. Do not repurpose the legacy chat_participants table or expose typing on public broadcast topics.

First release should cover canonical one-to-one conversations only. Before adding the backend to the reconciled database baseline:
- Use server-derived active character, never a caller-supplied sender identity; verify both current participants, open direct conversation and current messaging permission in both directions.
- Respect reciprocal blocks, viewer mutes and the sender's presence/privacy preferences. Never include draft content, keystrokes, text length, other private conversations, or last-seen data.
- Store only short-lived activity, expire automatically within seconds, throttle updates and reject arbitrary conversation IDs. Stop on blur, send, empty draft, hidden page, character switch, disconnect and unmount; expiry must remain authoritative if the stop signal fails.
- Expose only an authorized recipient's indicator; deny anonymous, unrelated, removed, blocked, stale and inactive characters, and leave group/legacy fallback conversations disabled.
- Verify authenticated staging fixtures, authorization changes mid-conversation, multiple tabs, rate limits, network failures and cleanup before enabling. Do not introduce an unapplied migration dependency into the live UI.

The current private-message header uses the already deployed visible-presence API and never describes absence as offline. This is independent of future typing indicators.
