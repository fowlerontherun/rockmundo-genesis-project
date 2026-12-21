# Phase 10 — Gigs and live performances (initial implementation)
Refs #5454 and #5444. Baseline 964800c782520c9b634f5fd2dc969efb3f282cc7. Keep VITE_UI_V2_ENABLED unset in production.

## Implementation
- Reuse the existing venue art, band workflow, gig tabs and management handlers. Add concert overview with status counts, venue search/capacity ordering, compact booking cards, actual venue/capacity and booking dialog summary, linked prep workspaces.
- Add gig detail hero and explicit reopen action after dismissing the existing stage viewer. Preserve automatic stage display and existing start/recovery/replay/result actions.
- In opt-in public live list, read scheduled_end alongside existing fields and reuse gigDisplayStatus to avoid listing expired in-progress rows as live. No state mutations or extra polling; existing query failure shown as unavailable. Own-band link uses existing performer route. This does not repair stuck database jobs.
- Compact history and report styling; headline financial/attendance/growth/XP values respect metric availability. Hide inert replay placeholder in V2 report; existing gig/history replay entry points retained. Further detailed report financial/technical fallback audit remains.
- Three targeted pure presentation cases added. No scheduling, simulation, payouts, permissions, cron or migration changes.

## Required validation
- Run targeted gig tests and existing booking/cancellation, ticketing, audience, status, viewer, replay and outcome suites in both flag configurations, app typecheck and both builds. Compare failures against main. Historical finance and gig SQL failures (missing profile_id) and 201 unit failures were observed in prior phases; do not suppress or claim resolved.
- Authenticated scheduled/live/expired/processing/completed/failed/cancelled states, solo/no-band, multiple bands, NPC and festival flows, actual booking/settlement and travel/preparation guards. Verify shared live listing field availability and permissions, check-in and polling, close/reopen stage and supported replay. Test profile/band switch and data errors.
- Actual desktop 1920/1440/1280 and mobile 390 screenshots, original concept/style comparison, accessible keyboard, overflow, missing artwork, performance and default-off rollback.

Connector environment does not have a full installed checkout or authenticated staging session. Tests, app builds and screenshots for this commit have not been run here. Keep issue open; initial PR draft pending CI and remaining full workflow/visual validation.

## Follow-up review
- Standalone copied helper and gigDisplayStatus compiled with strict TypeScript (ES2021, CommonJS); 12 Node assertions passed covering authoritative state counts, elapsed gigs, empty/unknown data, search, capacity order and known zero. This was not a repository build or Vitest execution.
- Add result_ready_at to V2 shared-gig read so completed reports are distinguished from processing. Preserve absent aggregate performance ratings and display existing financial metrics directly without constructing zero-valued residuals. One additional rating test added. Fresh CI and browser validation still required.
