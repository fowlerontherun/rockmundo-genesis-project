# Phase 8 — Songwriting workspace (initial implementation)

Refs #5452 and #5444. Baseline 4d5eb683286da9614a3c239cf254f2b1e2d2ad5a. Keep VITE_UI_V2_ENABLED unset in production.

## Changes
- Writing workspace hero uses existing local registered artwork and existing project/catalogue counts. Unavailable counts remain unknown. Existing Basic/Advanced Song, project filters, invitations, session and polish dialogs retain their handlers.
- V2 project panels use compact management styling; finished songs summary becomes a dense list.
- Song catalogue uses a scroll-contained table with keyboard-accessible song details and existing management/audio/archive/licensing/contribution/stat refresh actions. Existing filters, sort and queries remain unchanged.

## Verification to run before review/merge
- `npx vitest run src/components/songwriting src/components/songs src/pages/__tests__` (narrow to relevant suites as needed), with VITE_UI_V2_ENABLED=true and unset.
- `npm run typecheck` and both production build configurations; compare targeted lint to main.
- Authenticated solo/co-write/first-song creation, sessions, finish/skip/final polish, invitations, ownership isolation, AI audio, catalogue actions, route navigation and flag rollback.
- Capture actual desktop (1280×720, 1440×900, 1920×1080) and mobile (390px) comparisons; check keyboard/focus, overflow, visual sign-off, load performance.

No local repository checkout/dependencies or authenticated staging session was available in the connector-based editing environment. Tests, builds, screenshots and live writes have NOT been run. Initial PR remains draft; do not mark phase complete. Further workflow simplification, detailed catalogue/quality review and any findings from regression validation remain outstanding. No schema, economy, rewards or production flag changes.
