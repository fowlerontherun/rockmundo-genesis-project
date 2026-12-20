# Persistent player HUD · #5447

Enable with `VITE_UI_V2_ENABLED=true` at build time. Disable the flag and rebuild to return to the previous HUD. No migration or player data changes are required.

## Visual review

The paired Chromium captures use the same isolated fixture on merged Phase 2 (58793e8) and this branch, with reduced motion enabled. The desktop shell hosts Band Equipment. The companion capture isolates MobileShell with its outlet empty and the new details expanded. Player, calendar, activity, finance and unread data are synthetic. Network-dependent utilities are stubbed. The initials demonstrate the missing portrait fallback. Authenticated portrait and utility validation is pending.

| View | Before | After |
| --- | --- | --- |
| 1920 × 1080 | [Before](before-1920.png) | [After](after-1920.png) |
| 1440 × 900 | [Before](before-1440.png) | [After](after-1440.png) |
| 1280 × 720 | [Before](before-1280.png) | [After](after-1280.png) |
| 1024 × 768 | [Before](before-1024.png) | [After](after-1024.png) |
| 768 × 1024 | [Before](before-768.png) | [After](after-768.png) |
| 390 × 844 shell | [Before](before-390.png) | [After](after-390.png) |
| 390 × 844 companion | [Before](before-mobile.png) | [After](after-mobile.png) |

The expanded desktop strip uses charcoal surfaces and divided columns. The sidebar carries the career title and lifetime XP threshold. The toolbar shows remaining XP and opens the existing milestone dialog. Initial captures showed values wrapping letter by letter. Flattening the secondary group into the desktop row fixed that regression. In the English fixture, the desktop workspace gives up 61 px at widths of 1024 and above, 42 px at 768 and 40 px at 390. Body and workspace widths fit each viewport. Check longer translated labels and multiple currencies in staging.

## Data and performance

- Career display and level celebrations share one existing observer in the desktop shell. The companion keeps its own standalone indicator. The gain message only compares successive valid readings for the mounted profile. Login recap, reward calculations and achievements are unchanged.
- The existing primary band query supplies both chat and the identity panel. Game data supplies vitals, fame, city and the XP wallet. Attribute points are labelled separately. The local clock uses the city time zone. Game date and activity use existing shell controls.
- The HUD can initiate two financial reads on a cold desktop load. Available cash uses the primary player account. Bank balances use the same profile-checked finance command centre request as Finances, summed by currency across personal bank accounts. The companion defers the latter until expanded. The command centre returns a broader snapshot than the HUD needs. Measure payload and latency with a live character before rollout.
- Existing query invalidations refresh balances. Banking now also invalidates primary cash. No new network interval, realtime subscription or write was added. Verify refresh for transactions outside Banking on staging.

## Release gate

Test with authenticated new, established, bandless and multi-character accounts. Confirm portrait and role, switching during pending reads, level-up and login recap, live deposits and purchases, travel, active scheduled work, offline recovery, unread states, VIP, chat, radio, settings, keyboard access and specialised game modes. Compare against original approved artwork and verify the flag-off build. Keep #5447 open for review, merge and post-merge validation.

## Checks

- 77 tests passed across ten suites covering the HUD, login summary, module tabs, chat layout, character switching, mobile shell, app bar, home, translations and banking. The HUD tests exercise stale character data, vitals, zero balances, finance changes, city changes, unavailable states, mobile expansion, XP feedback and the level cap.
- TypeScript passed. Repository ESLint reported 2,867 errors and 251 warnings against 2,869 errors and 251 warnings on 58793e8. The normalized diff removed two explicit-any errors in FMChatDock and introduced no findings.
- Browser and unit fixtures do not validate real service responses or production load. See #5447 for release checks and PR status.
