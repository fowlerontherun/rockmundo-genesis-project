# Phase 5 • Dashboard

References #5449 and #5444. Based on main 83807b5. Set `VITE_UI_V2_ENABLED=true` at build time to preview on /home. Unset it and rebuild to restore the legacy layout. No changes to production configuration, routes, storage or permissions.

The Today tab keeps onboarding and warnings above the summary. The existing schedule, briefing and reminders remain below it. Open **Personalised overview and recommendations** for the configurable widgets, wellness drawer, next steps and highlights. The other eight tabs still use the existing query parameter and content.

The summary shares the active profile, membership cache, generated goals, briefing and quick-action catalogue. The V2 briefing includes sessions already underway by checking their end time. Five supplemental reads cover band identity, the next scheduled gig, active or scheduled recording, three highest levels and three recent contacts. No new timers or subscriptions. The banner prefers the band playing the next gig, then the first active band by name. Ticket progress uses reported sales against venue capacity. Recording progress shows scheduled time elapsed at render, not audio quality or completion. Pending results, missing measurements and empty lists have separate presentations.

## Chromium captures

| Viewport | Legacy | V2 |
| --- | --- | --- |
| 1280 × 720 | [Before](before-1280.png) | [After](after-1280.png) |
| 1440 × 900 | [Before](before-1440.png) | [After](after-1440.png) |
| 1920 × 1080 | [Before](before-1920.png) | [After](after-1920.png) |
| 390 × 844 | [Before](before-390.png) | [After](after-390.png) |

Full-height component captures with reduced motion, synthetic data and no backend. The fixture compares the existing summary tabs and quick actions with the compact tabs and Today board, including sample objective links. It excludes shell, onboarding and retained detail sections. Seven registry images decoded and no horizontal overflow was observed. The visual reference available here was the composition described in the epic.

## Release blockers

- Compare against the original concept image and verify the full authenticated shell, mobile companion, keyboard focus, zoom and long translations. Measure authenticated load time and query counts against the legacy dashboard.
- Check new, solo, established and multi-band characters on staging, including switching profiles, missing uploads, private data, restricted roles, network failures, booking and studio transitions. Verify actual ticket counts, time zones and summary freshness after writes.
- Exercise tab URLs and history, inbox, reminders, profile edits, saved panel order, onboarding, VIP, rewards, recap, survey and existing schedule writes with disposable accounts. Repeat with the flag unset. Keep both issues open through review and post-merge verification.
- Repository lint has historical failures. Targeted ESLint reports the same 17 explicit-any errors in the briefing code as on main, now split between the component and extracted hook. The existing ignore rule skips Dashboard.tsx. The new board, data adapter and board tests lint cleanly.

## Commands

```sh
VITE_UI_V2_ENABLED=false node_modules/.bin/vitest run src/components/dashboard src/pages/__tests__/Dashboard* src/components/fm/PlayerHud.test.tsx src/components/game-art --maxWorkers=1 --minWorkers=1
VITE_UI_V2_ENABLED=true node_modules/.bin/vitest run src/components/dashboard src/pages/__tests__/Dashboard* src/components/fm/PlayerHud.test.tsx src/components/game-art --maxWorkers=1 --minWorkers=1
node_modules/.bin/eslint src/pages/Dashboard.tsx src/components/dashboard/{TodaysBriefing,TodayBoard,TodayBoard.test,DashboardToday,DashboardToday.test}.tsx src/components/dashboard/useBriefing.ts
NODE_OPTIONS=--max-old-space-size=6000 npm run typecheck
NODE_OPTIONS=--max-old-space-size=6000 VITE_UI_V2_ENABLED=true npm run build
NODE_OPTIONS=--max-old-space-size=6000 npm run build
```
