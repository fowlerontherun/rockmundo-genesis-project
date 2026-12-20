# Phase 2 • Game shell

The pilot extends the Phase 1 Vite switch. Build with `VITE_UI_V2_ENABLED=true` to enable it. Unset the variable and rebuild to restore the legacy shell. The switch does not change route registration, player records, permissions, the desktop size gate, or the order in which Layout selects the festival, mobile and desktop shells.

## Navigation

- The player rail uses nine modules with stable IDs. Select another module to resume its last eligible detail screen, then select the active module to open its hub. The Home control in the quick actions bar can also resume from the hub. Schedule belongs to Dashboard and Shop to My Life. Each retains its contextual actions.
- The sidebar contains the portrait, saved favourites, current sections and inbox. The portrait reads the active profile from the existing game context and falls back to an initial. The admin link remains gated by the role hook. City Hall is a separate shortcut for current mayors. HubLayout, page tabs and drill-down controls stay in the workspace.
- Module history is scoped to the active character and browser tab. It survives refresh, retains ordinary query filters and simple anchors, and excludes sensitive query keys, checkout returns, admin and mayor office pages. It does not overwrite the legacy navigation store.
- The status bar hosts search and the favourite toggle. Ctrl+K or Cmd+K opens the existing command palette. The previous floating favourite control could obscure equipment actions. The sidebar and palette share the existing role result. No new polling or data fetches were added.

[Route inventory](routes.md) covers 497 App route entries including index routes, aliases, mobile and admin boundaries, nested festival paths and fallbacks. The inventory test checks every configured module, sidebar, tab and quick-action path against registered paths and compares ownership for static player redirects. This does not prove that every data-dependent route is usable for every role.

## Screenshots

Isolated Chromium production fixtures with Phase 1 enabled on both main (6dd51d5) and the branch. The desktop captures render the actual shell, sidebar, status bar, quick actions, palette and Band Equipment page. A cached test row and test profile replace live data. Session-dependent widgets such as radio and notifications use stand-ins, and chat is omitted. No production account or writes were used.

| Viewport | Main | Phase 2 |
| --- | --- | --- |
| 1920 × 1080 | [Before](before-1920.png) | [After](after-1920.png) |
| 1440 × 900 | [Before](before-1440.png) | [After](after-1440.png) |
| 1280 × 720 | [Before](before-1280.png) | [After](after-1280.png) |
| Tablet landscape 1024 × 768 | [Before](before-1024.png) | [After](after-1024.png) |
| Tablet portrait 768 × 1024 | [Before](before-768.png) | [After](after-768.png) |
| Narrow desktop 390 × 844 | [Before](before-390.png) | [After](after-390.png) |
| Companion Quick Actions 390 × 844 | [Before](before-companion.png) | [After](after-companion.png) |

The separate 390px MobileShell fixture opens the real companion Quick Actions sheet with its data sources isolated. ImageMagick compare -metric AE found zero differing pixels.

The isolated desktop fixture bypasses Layout. Below 1440px production still respects the existing desktop opt-in and mobile bridge. The new gold underline and side marker identify the current module and section without relying on colour alone. The dedicated portrait replaces a second logo. Moving the quick controls alongside the rail kept the same workspace height at 1280, 1440 and 1920px. The 390px workspace grew from 150px to 334px with no horizontal content overflow. Desktop fixture gzip sizes changed from 47.89 to 48.17 kB CSS and 319.45 to 322.19 kB JS.

Chromium exercised all nine module URLs, restoration of a filtered inventory link with an anchor, Back and Forward, sidebar collapse and expansion, and Ctrl+K. The fixture keeps the same equipment page mounted while checking URL changes.

## Reproduce automated checks

Run from the repository root with the default flag unless shown otherwise.

```sh
node_modules/.bin/vitest run src/config/__tests__/shellNavigation.test.ts src/config/__tests__/shellInventory.test.ts src/config/__tests__/navigationHistory.routeSmoke.test.tsx src/config/__tests__/routeOwnershipAudit.test.ts src/mobile/routeBridge.test.ts src/mobile/shell/MobileShell.test.tsx src/lib/sidebarNavigation.test.ts src/lib/__tests__/navigationProductivity.test.ts src/lib/api/__tests__/mayorOfficeNavigation.test.ts src/features/festival-company/__tests__/festivalModeShellC3.test.ts src/config/fmNavigation.menu.test.ts src/config/fmNavigation.overhaul.test.ts src/hooks/__tests__/useNavigationScroll.test.tsx src/config/__tests__/fmNavigation.*.test.ts --maxWorkers=1 --minWorkers=1
node_modules/.bin/vitest run src/components/fm/ModuleTabs.test.tsx
export NODE_OPTIONS=--max-old-space-size=6000
export VITE_UI_V2_ENABLED=true
npm run lint
npm run build
npm run typecheck
```

The previous festival shell test searched for an obsolete exact mobile condition. This also failed on main. It now checks that the attendance guard exists and precedes both actual shell render points.

## Before merge

Validate with authenticated staging accounts and disposable data. Repeat captures through Layout, verify real chat, radio, notifications, character switching, inbox and role changes, exercise existing write actions, check the mobile bridge and festival return path, and compare authenticated load timings. Review the visual result against the approved reference images if available. Keep #5446 open until merged and verified.
