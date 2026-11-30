# Mobile companion alerts (Phase 2A)

## Scope

RockMundo Mobile is a companion to the desktop-first game. These alerts are **opt-in on-device notifications while the app is running**, not remote/background Web Push. The settings screen at `/mobile/alerts` is available from the account menu and quick actions. No gameplay rules, rewards, or progression are changed.

- **Direct messages:** existing RLS-protected `notifications` for canonical conversation sends (respecting muted conversations), plus unlinked legacy direct-message fallback rows, scoped to the active recipient profile. The lock-screen alert never contains message text or a sender name.
- **Upcoming activities:** the consolidated character schedule. Reminders appear once when the activity is within 15 minutes of its start, with completed/cancelled activities and date-only festival placeholders excluded.
- **University course completions:** authoritative completed enrollments, scoped to the active profile. No client-side awards or inferred rewards.
- **Quiet hours:** default 22:00–08:00 in the device's local timezone. Events during quiet hours are skipped, not queued for later. Browser permission is requested only from an explicit button click.

Preferences and opaque shown-event IDs are held in local storage, separately per signed-in account and active character. Alerts default to **off**, use best-effort duplicate suppression across reloads and tabs on the same origin, and use the existing service worker's click handler to return to supported `/mobile` routes.

## Manual QA before merging

1. Open the mobile companion over HTTPS, then visit Notifications from the account menu. Confirm no browser permission request appears before pressing **Enable notifications**.
2. Enable and use **Send a test alert** on Android Chrome, desktop Chrome, and an installed iOS home-screen app where supported. Tap the alert to return to `/mobile/alerts`.
3. Send a friend DM to the active character. Confirm one generic notification, no private text, and tap-through to friends chat. Switch characters and verify alerts don't cross over.
4. Book an activity starting in 15 minutes. Confirm one reminder; verify no alert for cancelled, completed, or date-only festival entries.
5. Complete a university course through the normal server process; confirm an alert without duplicate XP or reward side effects.
6. Set quiet hours to include the current local time. Confirm new items remain in the in-game inbox but do not generate device alerts.
7. Turn alerts off and verify no new device alerts. Block notification permission in browser settings and confirm the UI explains how to unblock it.

## Future background push phase

The page does **not** claim it can notify after the browser/PWA is closed. Genuine remote delivery needs separate, reviewed infrastructure: a per-device Push API subscription endpoint under RLS, authenticated server-side VAPID delivery, per-profile consent, removal/revocation, notification routing, expiry and idempotency, rate limits and opt-out handling. On iOS, web push requires a supported home-screen-installed app. Do not enable server delivery or store VAPID private keys in client code.
