# Mobile companion alerts (Phases 2A and 2B)

## Scope

RockMundo Mobile is a companion to the desktop-first game. The existing Phase 2A alerts work **while the app is running**. Phase 2B adds a **separate, optional Web Push subscription** for generic alerts while the app is closed. The settings screen at `/mobile/alerts` is available from the account menu and quick actions. No gameplay rules, rewards, or progression are changed.

- **Direct messages:** existing RLS-protected `notifications` for canonical conversation sends (respecting muted conversations), plus unlinked legacy direct-message fallback rows, scoped to the active recipient profile. The lock-screen alert never contains message text or a sender name.
- **Upcoming activities:** the consolidated character schedule. Reminders appear once when the activity is within 15 minutes of its start, with completed/cancelled activities and date-only festival placeholders excluded.
- **University course completions:** authoritative completed enrollments, scoped to the active profile. No client-side awards or inferred rewards.
- **Quiet hours:** default 22:00–08:00 in the device's local timezone. Events during quiet hours are skipped, not queued for later. Browser permission is requested only from an explicit button click.

Foreground preferences and opaque shown-event IDs are held in local storage, separately per signed-in account and active character. Alerts default to **off**, use best-effort duplicate suppression across reloads and tabs on the same origin, and use the existing service worker's click handler to return to supported `/mobile` routes.

Background opt-in uses a Push API endpoint, the browser's Web Push encryption keys, a device/account owner, the active character, per-category consent and quiet hours. Private server tables are RLS-enabled and have no direct `anon` or `authenticated` table access. The authenticated subscription Edge Function checks account and profile ownership before writing to them. Sign-out attempts server revocation and always locally unsubscribes the browser. A notification contains only a generic category message, never a sender, private message, schedule title or gameplay data. The worker only reads the state it needs to decide whether to notify. **The background feature remains unavailable until the server has been configured and explicitly enabled.**

## Manual QA before merging

1. Open the mobile companion over HTTPS, then visit Notifications from the account menu. Confirm no browser permission request appears before pressing **Enable notifications**.
2. Enable and use **Send a test alert** on Android Chrome, desktop Chrome, and an installed iOS home-screen app where supported. Tap the alert to return to `/mobile/alerts`.
3. Send a friend DM to the active character. Confirm one generic notification, no private text, and tap-through to friends chat. Switch characters and verify alerts don't cross over.
4. Book an activity starting in 15 minutes. Confirm one reminder; verify no alert for cancelled, completed, or date-only festival entries.
5. Complete a university course through the normal server process; confirm an alert without duplicate XP or reward side effects.
6. Set quiet hours to include the current local time. Confirm new items remain in the in-game inbox but do not generate device alerts.
7. Turn alerts off and verify no new device alerts. Block notification permission in browser settings and confirm the UI explains how to unblock it.

## Phase 2B rollout (not enabled by code merge)

Background Web Push needs operational setup separate from deploying the frontend:

1. Review and apply `supabase/migrations/20261130181053_mobile_companion_web_push.sql` to the target project in a controlled migration run. It creates private device, subscription and outbox tables, an enqueue function and an atomic `SKIP LOCKED` claim function. Migration does **not** register a cron job or send any push.
2. Generate a VAPID P-256 key pair (`npx web-push generate-vapid-keys`), and store `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, and `WEB_PUSH_VAPID_SUBJECT` (for example, a project support `mailto:`) in Edge Function secrets. Never store the private key in a frontend environment variable, migration, repo, or logs.
3. Generate an unrelated random secret of at least 32 characters as `MOBILE_PUSH_DISPATCH_SECRET`, kept only in Edge Function secrets and the server-side scheduler secret store. Leave `MOBILE_PUSH_ENABLED` unset (or set to `false`) until staging checks pass and the live worker is ready. `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are supplied to hosted Edge Functions by Supabase.
4. Deploy `mobile-push-subscriptions` with JWT verification on, and `mobile-push-dispatch` with JWT verification off **only because it requires the independent `x-mobile-push-token` secret**. Use the matching entries in `supabase/config.toml` and verify the deployed gateway settings.
5. Configure a trusted server-side scheduler to **POST** to `https://<project-ref>.supabase.co/functions/v1/mobile-push-dispatch` once per minute with `x-mobile-push-token: <scheduler secret>`. Use secret-store injection, never a committed SQL literal or exposed browser token. An external scheduler or a Supabase Cron/pg_net task that retrieves the secret from Vault can be used. Do not configure a public or unauthenticated invocation route. Keep logs free of endpoints, keys and message bodies.
6. On staging, set `MOBILE_PUSH_ENABLED=true` in both functions' shared Edge Function environment, then verify end to end on supported devices. Only after rollout approval, add live secrets, configure the live scheduler and set `MOBILE_PUSH_ENABLED=true` in production. The frontend GET availability check requires this flag and only exposes the public VAPID key; it never subscribes automatically. A user must separately press **Enable notifications** and **Enable background notifications**. To pause the rollout, remove or set the flag to `false` and disable the scheduler. Status, unsubscribe and sign-out requests remain available for cleanup.

The event collector polls recent canonical `direct_message` notifications (which already respect conversation mutes), unlinked legacy DMs, course completions and canonical scheduled activity rows. Unlike the foreground companion, **background activity alerts do not yet cover every merged schedule source**. It does not mutate game records. A per-subscription outbox deduplicates events, skips quiet-hours events instead of replaying them later, prunes old receipts and retries transient push-service errors with a bounded backoff. Each device supports up to ten registrations per account, with a separate preference row per active character.

On iOS, Web Push requires a supported, Home Screen-installed web app. Browser and OS notification controls may still suppress or delay delivery. An inactive or expired push endpoint is removed after the push service reports it invalid. Delivery is best effort, not a guarantee of a particular wake-up time.

## Phase 2B manual QA before enabling live delivery

1. Confirm no background permission or subscription is requested automatically on page load, and that the extra opt-in is hidden while the Edge Function is unconfigured.
2. Opt in on Android Chrome or an installed supported iOS PWA, close all RockMundo tabs, send a canonical DM, run the dispatcher, and verify a generic push returns to `/mobile/chat?room=friends` with no message text. Repeat with a muted conversation; expect no push.
3. Complete a course; verify one generic push only, without an additional award. Schedule an activity within fifteen minutes; verify cancellation/rescheduling suppresses an outbox reminder.
4. Test quiet hours across midnight and timezone/DST transitions; messages during quiet hours stay in the game but never push later. Change a category or disable background and ensure pending jobs stop.
5. Repeat with two characters and two accounts on the same browser; ensure no cross-account push access or message body leakage. Sign out and verify the subscription becomes invalid locally and is removed from the server when reachable.
6. Test unreachable push service, transient retry, a 404/410 expired endpoint, concurrent worker claims, and late delivery after an activity's start. Confirm repeated worker invocations do not duplicate an event.
7. Check response counts, database load, monitoring and retention on staging. Keep the live cron disabled until operational ownership, secret rotation and rollback are agreed.
