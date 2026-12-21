# Phase 6 • Character and My Life

References #5450 and #5444. Based on the merged Phase 5 dashboard at e46b7fe. Build with `VITE_UI_V2_ENABLED=true` and open `/character`. Unset the flag and rebuild to restore the legacy presentation.

## What changed

- The profile reuses the dashboard’s linked FM panel, portrait component and artwork registry. The uploaded portrait falls back to the artist’s initial. **Preview stage look** loads the existing stage portrait renderer on demand. No invented portrait, stat or progress estimate is used.
- The page waits for the active profile to match game data. Changing character resets the preview, filters gear and skill records by profile, and withholds a mismatched XP wallet. The equipped list reuses the Gear inventory cache, including crafted items, without requesting the shop catalogue. It shows up to three equipped items and links to the complete loadout.
- The profile reuses owned skins, properties, rental and vehicle data. Five character-scoped count reads summarise personal instruments, active university courses, connections, children and unlocked achievements. Each has its own error state. No polling, migrations or new writes.
- Wardrobe opens the Avatar Creator. Clothing Shop remains separately accessible. Owned garments use validated preview frames when available. V2 keeps the selected pattern and accent when changing starter garments. The existing keep-colour option controls the primary dye.
- The management pages share illustrated My Life navigation. Wellness retains unlock tiers and warnings. Estate and garage cards retain existing transaction controls. Housing keeps both admin gates and the separate pet ownership enablement checks. No public pet route was added.
- Detailed education, relationships and family screens are unchanged. Existing pinned achievements, badge editing and recent events remain in the disclosure.

## Chromium comparison

| Viewport | Legacy | V2 |
| --- | --- | --- |
| 1280 × 720 | [Before](before-1280.png) | [After](after-1280.png) |
| 1440 × 900 | [Before](before-1440.png) | [After](after-1440.png) |
| 1920 × 1080 | [Before](before-1920.png) | [After](after-1920.png) |
| 390 × 844 | [Before](before-390.png) | [After](after-390.png) |

Full-page captures of CharacterOverview and HubLayout with reduced motion, synthetic cached data, and a repository avatar as the fixture photo. No authenticated shell, stage render, live account or backend was used. All four viewports fit horizontally. The primary visual references available were the written concept in #5444 and the Phase 5 dashboard. Compare against the original image before sign-off.

## Verification

```sh
VITE_UI_V2_ENABLED=true node_modules/.bin/vitest run src/lib/wellnessSystem.test.ts src/lib/wellnessCanonical.test.ts src/pages/CharacterOverview.test.tsx src/components/character/CharacterLife.test.tsx src/hooks/usePlayerEquipmentMutations.test.tsx src/features/player-model/OwnedClothingWardrobe.test.tsx src/features/player-model/StarterWardrobe.test.tsx src/components/character/CharacterSwitcher.test.tsx src/pages/__tests__/InventoryEquipment.summary-navigation.test.ts src/features/pets/PetManagementPanel.test.tsx src/features/pets/petManagement.test.ts src/components/band/PortraitLineup.test.tsx src/components/dashboard/TodayBoard.test.tsx src/config/__tests__/fmNavigation.character.test.ts src/components/fm/PlayerHud.test.tsx --maxWorkers=1 --minWorkers=1
VITE_UI_V2_ENABLED=false node_modules/.bin/vitest run src/lib/wellnessSystem.test.ts src/lib/wellnessCanonical.test.ts src/pages/CharacterOverview.test.tsx src/components/character/CharacterLife.test.tsx src/hooks/usePlayerEquipmentMutations.test.tsx src/features/player-model/OwnedClothingWardrobe.test.tsx src/features/player-model/StarterWardrobe.test.tsx src/components/character/CharacterSwitcher.test.tsx src/pages/__tests__/InventoryEquipment.summary-navigation.test.ts src/features/pets/PetManagementPanel.test.tsx src/features/pets/petManagement.test.ts src/components/band/PortraitLineup.test.tsx src/components/dashboard/TodayBoard.test.tsx src/config/__tests__/fmNavigation.character.test.ts src/components/fm/PlayerHud.test.tsx --maxWorkers=1 --minWorkers=1
NODE_OPTIONS=--max-old-space-size=6000 npm run typecheck
NODE_OPTIONS=--max-old-space-size=6000 VITE_UI_V2_ENABLED=true npm run build
NODE_OPTIONS=--max-old-space-size=6000 npm run build
```

## Release blockers

- Verify real uploads, saved models, tattoos, garment variants, custom colours, crafted instrument visuals and mobile companion rendering. Exercise switching during slow reads and failed saves. Compare authenticated payload, image sizes and time to usable controls with main.
- On disposable staging accounts check profile edits, wardrobe save/reload, equip and unequip, inventory sale, housing and vehicle transactions, gated pet care and ownership. Verify role restrictions, keyboard navigation, translated text, state recovery and deep links with both flag settings.
- Targeted ESLint comparison with main found no new diagnostics. The existing equipment hook and development navigation have baseline diagnostics. The repository ignores the affected page files. Full repository lint remains a release blocker.
- The legacy StarterWardrobe test expects pattern and secondary colour retention. That case fails on main and with V2 disabled. The fix is scoped to V2. Resolve legacy behaviour before rollout. Keep the phase open through review, merge and post-merge validation.
