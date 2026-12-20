# UI V2 • Phase 1

Set `VITE_UI_V2_ENABLED=true` and restart Vite or rebuild. Unset it and rebuild to roll back. The pilot is the existing Band Equipment page at `/stage-equipment`. No saved preferences or server state are involved.

## Applying the theme

Import `uiV2Class` from `@/config/uiV2` and `@/components/fm/ui-v2.css` in a migrated page. Pass the class to its FMPageScaffold in every render path. Keep portals, shell, admin and mobile roots outside the scope until separately reviewed. The existing index.css palette, Tailwind mappings and module colours remain inherited everywhere else.

| Role | Use |
| --- | --- |
| Canvas and panels | `--fm-bg`, `--fm-panel`, `--fm-panel-2`, `--fm-border` supply charcoal surfaces and metallic edges. Card already supplies rm-game-panel. |
| Text | `--fm-fg`, `--fm-fg-muted`, `--fm-fg-subtle` for content and labels. Default 14px at 16px root, tabular numbers, 12px scaffold gap via --rm-gap. |
| Actions | Button primary uses --primary and --primary-foreground. --fm-accent colours the selected SummaryTab underline and --ring supplies keyboard focus. Preserve touch targets. |
| Stats and tables | Use rm-stat on a label/value pair. Table retains compact cells, scrolling and a distinct header. Keep units and labels visible. |
| Progress | --fm-good for positive progress. For development set `[--progress-tone:var(--fm-skill)]` on Progress. Supply a name and numeric value for assistive technology and display the score in text. |

## Evidence

Chromium rendered the production-built page in isolation using a test band, one cached equipment row and no backend connection. Both versions use identical data. These captures omit the authenticated shell and viewport gate. The 390px view tests component reflow only. Main at 9c2175a had no tracked screenshot baseline for this route.

| Viewport | Main | Enabled |
| --- | --- | --- |
| 1280 × 720 | [Before](before-1280.png) | [After](after-1280.png) |
| 1440 × 900 | [Before](before-1440.png) | [After](after-1440.png) |
| 1920 × 1080 | [Before](before-1920.png) | [After](after-1920.png) |
| 390 × 844 | [Before](before-390.png) | [After](after-390.png) |

- With the flag unset, ImageMagick compare -metric AE found zero differing pixels versus main at each of the four sizes.
- Vite production fixture gzip sizes went from 47.26 to 47.89 kB CSS and 122.67 to 122.71 kB JS. No new requests, timers or images. This measures transfer size only.
- WCAG relative luminance on solid panel 2 gives 13.12:1 for foreground, 7.89:1 muted, 9.08:1 gold, 6.45:1 skill purple and 8.63:1 green. Dark on gold is 11.69:1. Green on the progress track is 4.86:1.
- Keyboard Tab focused Back with a 2px gold outline. ArrowRight from Live setup selected Inventory and retained the unrelated query parameter. Reduced motion changed the indicator transition from 150ms to 0ms. Body width matched the viewport in all captures.
- Before merge, verify authenticated shell layouts at all four widths, role restrictions, deep links and history, dialogs and existing writes with disposable test data. Compare authenticated load performance. Keep #5445 open until verified.
