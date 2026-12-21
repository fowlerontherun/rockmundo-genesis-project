# RockMundo artwork system

Tracking #5444 and #5448. The base is the merged Phase 3 shell at b9376ad. Build with `VITE_UI_V2_ENABLED=true` to opt in. Unset the flag and rebuild to restore the previous presentation. Cosmetic cache invalidation applies to both versions. This work leaves the dashboard structure, schedules, rewards, permissions, data model and player uploads intact.

## Asset review

[Inventory of 488 files](inventory.csv) includes 398 pre-existing assets and 90 new WebPs. Regenerate after staging assets with `node scripts/artwork-audit.mjs > docs/ui-v2/phase-4/inventory.csv`. It records paths, bytes, format, content hashes, duplicates and suggested disposition. The scanner excludes this folder's own review screenshots. It cannot audit private storage objects or confirm rights to historical files.

| Area | Decision |
| --- | --- |
| Hub, news and dashboard | All 105 existing hub tiles have JPEG signatures under PNG filenames. Preserve their URLs. Replace mapped scenes with the registry. A gig-booking calendar, signs with malformed lettering, group photos and vivid illustrated tiles are poor substitutes for actual stages, places or members. Keep the icon fallback for unmapped or unavailable tiles. |
| Branding | The old logo and brand PNGs are identical. The new logo duplicates the public share logo. Check social previews and external consumers before removing or changing either pair. Review the 30 existing compression candidates separately. |
| Avatar, wardrobe, tattoos and instruments | Keep the six GLBs, stage materials, textures, sprites, player-model data, gig viewer and instrument catalog. The sidebar uses the saved player URL or their own initials. New profile IDs and image URLs remount the portrait. Never add a generated person as a fallback. |
| Band and releases | Keep the uploaded logo, actual members and existing ReleaseArtwork sleeve, which prefers the release upload. The publicity backdrop takes the saved primary genre, then genre, then a neutral backstage scene. Use unoccupied scenes for publicity, rehearsal or stage backgrounds. No separate band banner field was found on the current band record. |
| Gear | Keep the ten local gear photos and getGearImage mapping shared with shops. Use contain fitting to avoid cropping. Keep player-specific skins and crafted geometry in their existing 3D paths. A category thumbnail is not a preview of a particular crafted finish. |
| Places, business and learning | Keep city-specific admin graphics, housing images, company identity, learning covers, travel stamps and radio identity. Use contextual imagery behind HTML content. Generic skylines represent an environment, never an identified landmark. |
| Achievements, pets, vehicles and clothing | Retain earned badges, individual pet renderers, selected vehicle photos and actual equipped items. Award, pet, garage and wardrobe scenes are category illustrations only. |
| Generation | Keep generate-photo-avatar, generate-housing-image, generate-merch-image and the release designer isolated from shared scene rendering. The new system makes no generator requests. |

## Use and extension

[Scene registry](../../../src/components/game-art/registry.ts) owns source URLs, sizes, focal points, attribution, descriptions and activity, action, hub, venue and transport mappings. Its keys are checked before use. Components should pass an ID or resolve a real activity or venue type. Unknown venue types get a sound desk, with no implied crowd size. Existing hub tiles outside the map still use the legacy lookup.

[GameArtwork](../../../src/components/game-art/GameArtwork.tsx) owns rendering. Choose ArtworkFrame for a 4∶1 hero, 3∶2 tile, square thumbnail, 4∶5 portrait, 2∶3 full body or absolute background within a positioned parent. Use overlay when placing text above a background. Use ArtworkImage inside existing fixed-size layouts. Selection order is a caller's image, the registered scene, an optional fallback URL, then the placeholder or plain surface. Empty alt marks decoration. For informative images pass a localized alt, and keep real names, controls and progress in HTML. Override sizes for small slots. The frame reserves space while loading. No entrance animation, automatic preloading, navigation handlers or WebGL contexts are added.

CharacterPortrait supports reusable saved images for navigation, profiles and relationships. A missing photo falls back to initials. Keep the opt-in PortraitLineup for actual members. Its existing serial capture queue caches up to 12 visual combinations, accounting for appearance, rich clothing, tattoos, merchandise, instrument skins and crafted instruments. A separate strict query now shares the existing stage appearance invalidation prefix, so cosmetic updates invalidate both without reusing partial data. Live uploads that overwrite a URL in place still depend on storage cache headers or a versioned URL.

## Generation manifest

All 45 new scenes are original OpenAI ImageGen output made for this project from text prompts. Use is subject to the account's applicable OpenAI terms. No stock images, player data or third-party reference files were supplied. This does not assign a new licence to legacy assets or uploads. The inventory hashes identify the delivered variants. Source sheet IDs and row-major order follow.

| Source sheet | Row one | Row two | Row three |
| --- | --- | --- | --- |
| d3550aa2-b188-4eb4-b208-7e548755e2dc | writing studio rehearsal | club arena festival | backstage coach vinyl |
| e7fb9f58-8010-4375-ad95-3005de85fb5c | theatre stadium soundcheck | campus classroom library | airport train city |
| 2fc29c28-f8d0-43d3-94e3-ab1e2330454b | label workshop merch | apartment hotel gym | radio interview video |
| 90f9a544-1a89-40bc-9656-8c3b7e48a25c | wardrobe restaurant nightclub | pets relationships garage | bank boutique award |
| 52ed97ed-bfa5-48c7-9205-c35ac1d1c02c | mastering streaming lesson | newsroom office reception | advertising community training |

Use this reusable prompt with the registry descriptions as subjects.

> Create a 1536 × 1024 landscape contact sheet with three equal columns and three equal rows of distinct realistic documentary photographs, edge to edge. Use [nine subjects in row order]. Show an authentic music industry setting at eye level with a natural 35–50 mm perspective, detailed equipment, dark charcoal and brushed metal, warm amber practical lighting, restrained violet rim light and readable shadows. Place the subject near centre-right with room on the left for interface text. Keep the focal point visible in a wide centre crop. Exclude lettering, logos, borders, distorted instruments, oversaturation, invented members, recognizable people, cartoons and graphic overlays.

Review each cell and regenerate rejected work offline. Run `bash scripts/pack-artwork.sh sheet.png writing studio rehearsal club arena festival backstage coach vinyl` with the chosen nine unique IDs. The script requires ImageMagick only at authoring time. It trims cell edges, strips metadata and exports WebP at quality 82. Use fresh names for revisions so cached files cannot shadow replacements. Register the metadata and rerun the tests and inventory. Only approved variants ship. Generation is stochastic and the same prompt cannot guarantee identical pixels.

## Review captures

These paired production-mode Chromium fixtures use FMShell and the real activity, band, rehearsal, travel, recording and quick action components with synthetic data, stubbed service controls and reduced motion. They group components for comparison. No private player account or live gameplay was used. The empty band and initials illustrate missing-data states. The design comparison uses #5444's written direction. Original mockup files and authenticated staging were unavailable.

| View | Merged HUD | Artwork |
| --- | --- | --- |
| 1920 × 1080 | [Before](before-1920.png) | [After](after-1920.png) |
| 1440 × 900 | [Before](before-1440.png) | [After](after-1440.png) |
| 1280 × 720 | [Before](before-1280.png) | [After](after-1280.png) |
| 1024 × 768 | [Before](before-1024.png) | [After](after-1024.png) |
| 768 × 1024 | [Before](before-768.png) | [After](after-768.png) |
| 390 × 844 | [Before](before-390.png) | [After](after-390.png) |
| Music quick actions | [Before](before-actions.png) | [After](after-actions.png) |

The revised artwork removes the illustrated rehearsal speaker and replaces the generic band photograph with backstage equipment. An initial wide-screen crop showed only a desk lamp. Constraining the grid tracks and moving the focal point made the notebook and guitar visible. Dark overlays keep labels and controls independent of bright image regions.

## Performance and checks

- The 45 pairs occupy 1,688,252 bytes on disk. The 168 × 112 thumbnails peak at 8,166 bytes against a 12,000-byte budget. The 504 × 336 variants peak at 58,548 bytes against a 60,000-byte budget. Neither variant is intended for uncropped full-screen photography.
- At 1440 × 900 a local HTTP fixture serving production assets requested five scene files totalling 272,920 bytes before and 161,160 bytes after, a 41% reduction. The count stayed at five on a warm reload in Chromium with a one-hour cache header. Opening the Music menu via Enter added two thumbnails totalling 9,968 bytes. Chromium reused the larger writing and recording sources. Verify deployed cache headers separately.
- The [Phase 1 fixture](../phase-1/README.md) recorded 47.89 kB CSS and 122.71 kB JS gzipped. Its smaller component set makes direct timing comparisons unreliable. In the matched Phase 3 and 4 fixtures, entry CSS moved from 49.93 to 50.18 kB and JS from 321.12 to 321.62 kB gzipped. This measures asset sizes, not live page latency.
- Browser checks covered the six viewports above, keyboard menu opening and dismissal, and a two-second image delay at 390 px. The schedule link retained its bounding box. This check does not measure whole-page CLS.
- 72 tests across 18 suites passed with the flag enabled and again with it unset. The suite covers registry paths and budgets, fallback chains, switching portraits, changed outfits, serial rendering, upload priority, travel, activity selection, navigation, HUD and appearance invalidation. Reproduce from the repository root with the commands below.
- The production build passed with chunk size and Browserslist warnings. All 90 files matched their source bytes. TypeScript passed. Repository ESLint still reports the same 2,867 errors and 251 warnings as merged Phase 3 after normalizing source line numbers. The existing ignore list excludes Gear and GigBooking from that count.

```sh
node_modules/.bin/vitest run src/features/player-model/appearanceKey.test.ts src/components/game-art src/components/band/PortraitLineup.test.tsx src/components/band/portraitCaptureCache.test.ts src/components/dashboard/activityScene.test.ts src/components/hub src/components/fm/PlayerHud.test.tsx src/components/fm/ModuleTabs.test.tsx --maxWorkers=1 --minWorkers=1
npm run lint
NODE_OPTIONS=--max-old-space-size=6000 npm run typecheck
NODE_OPTIONS=--max-old-space-size=6000 VITE_UI_V2_ENABLED=true npm run build
diff -qr public/art/v2 dist/art/v2
```

## Open checks

Authenticated validation remains necessary for uploaded logos, full-body cosmetics, avatar changes across sessions, real band membership, studio sessions, equipment customisation, booking permissions, write actions, deep links and the mobile companion. Check visual parity with the flag off, compare against the original concepts and confirm production caching. The library supplies generic scenes, with specific city, individual gear, album and character imagery deliberately left to existing data. Bespoke high-resolution hero derivatives and rights review for legacy art remain open. No external asset licence is inferred from repository presence. Keep #5448 open through review, merge and validation.
