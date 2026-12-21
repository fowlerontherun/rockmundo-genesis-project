# Phase 7 · Band management

Tracks #5451 under #5444. Based on main f89f5ba after #5470. There were no open PRs at initial review. The written visual direction and merged dashboard and character UI informed this implementation. A separate band concept image was unavailable for comparison.

Only the literal build value `VITE_UI_V2_ENABLED=true` opts in. Leave unset or rebuild with false to restore the legacy UI. No migrations, stored player changes, new payment logic, gameplay rules or polling intervals.

## Player flow

- Open `/band` and select a band. Only explicit switches are remembered for this character in session storage. Restoring a choice requires a match in current memberships. Primary band and ownership are unchanged.
- Select a player to see their role, contribution, membership and travel status. Open the existing skills and schedule dialog for availability. Touring slots without a linked player use a fallback. Members & roles retains invitation, application and management controls.
- Use the banner for fame, history, chemistry and finance details. Chat and Earnings use local query tabs to avoid the public profile route. The overview reuses festival appearances and requests at most one upcoming rehearsal, gig, tour and release each. Their cache keys include character and band.
- Music, production and management links open the existing workflows. Crew and equipment still manage the primary band. Setlists retain their own eligibility selection. Always check the destination band before changing anything. Management screens keep their existing forms and controls with incremental layout and navigation changes.

## Visual comparisons

Full-page Chromium captures at the listed viewport sizes. Before uses the legacy branch and after uses V2. Both render the band manager in isolation with the same synthetic records and sample portraits. The outer application, authenticated services and downstream panels including the live band portrait are omitted. The screenshots demonstrate layout only. Document width matched each viewport.

| Viewport | Before | After |
| --- | --- | --- |
| 1280 × 720 | [Legacy](before-1280.png) | [V2](after-1280.png) |
| 1440 × 900 | [Legacy](before-1440.png) | [V2](after-1440.png) |
| 1920 × 1080 | [Legacy](before-1920.png) | [V2](after-1920.png) |
| 390 × 844 | [Legacy](before-390.png) | [V2](after-390.png) |

## Local checks

Chromium exercised switching to a solo artist, reloading, checking that Recruit was absent, switching back, selecting a player and a touring NPC, then selecting Chat, Earnings and Overview. Two contract suites initially referenced migration filenames absent from main. Only those paths changed, preserving the SQL assertions.

The extended suite exposed stale test assumptions about eligibility, toast text and the order and type annotation of rehearsal payer arguments. Updated the mocks and assertions against main and added coverage for losing eligibility between opening the dialog and submitting.

Reproduce the two targeted groups and production builds from the repository root.

```bash
export NODE_OPTIONS=--max-old-space-size=6000
npm run typecheck
for flag in true false; do
  export VITE_UI_V2_ENABLED="$flag"
  node_modules/.bin/vitest run src/components/band/BandSquad.test.tsx \
    src/components/band/BandCalendar.test.tsx \
    src/components/band/PortraitLineup.test.tsx \
    src/components/band/BandApplicationsList.test.tsx \
    src/components/band/InviteFriendToBand.test.tsx \
    src/features/band-recruitment \
    src/lib/__tests__/band-permissions.test.ts \
    src/lib/bandOverviewMetrics.test.ts \
    src/services/__tests__/bandInviteEligibility.test.ts \
    src/lib/rehearsalPresentation.test.ts \
    src/lib/rehearsalRsvp.test.ts \
    src/hooks/__tests__/rehearsalPaymentAndFundingConsistency.contract.test.ts \
    src/features/festivals/booking/setlistTransition.test.ts \
    src/pages/__tests__/StageEquipment.uiV2.test.tsx \
    src/pages/__tests__/InventoryEquipment.summary-navigation.test.ts \
    src/components/fm/PlayerHud.test.tsx \
    --maxWorkers=1 \
    --minWorkers=1
  node_modules/.bin/vitest run src/components/bands/BandFinancesTab.test.tsx \
    src/components/bands/__tests__ \
    src/components/band/BandApplicationDialog.test.tsx \
    src/components/band/BandInvitations.test.tsx \
    src/components/band/CrewCareerHistoryDialog.test.tsx \
    src/config/__tests__/fmNavigation.band.test.ts \
    src/features/festivals/appearances/bandFestivalAppearances.test.ts \
    src/features/gig-experience/services/replayStageEquipment.test.ts \
    --maxWorkers=1 \
    --minWorkers=1
  npm run build
done
```

A second mobile run simulated a membership failure and retried with an empty result. The error, Retry, no-band view, browse and finder destinations passed at 390 px.

The application and Node TypeScript checks passed. The two tests edited while those checks ran also passed a separate TypeScript check.

Both flag states passed 149 tests across 30 files (87 + 62). Both Vite builds passed with browser data, mixed import and chunk-size warnings. The BandManager chunk was 54.07 kB gzip enabled and 51.23 kB disabled. The calendar cache key appeared only in the enabled output.

## Release blockers

Keep #5451 open and the production flag off pending the following checks.

- Review the full authenticated shell with HUD, custom artwork, long names, touch and keyboard navigation at the four sizes above. Compare with the original approved artwork and confirm the full overview length with live panels.
- Use staging characters with no band, a solo project, multiple bands and an inactive membership. Switch character and band during slow requests, reload and use browser history. Confirm no stale data or actions. Verify deep links, disabled flag behaviour, retries and restricted reads.
- Compare leader, delegated role, ordinary member and non-member access. Check human skills and daily availability, touring slots, editing roles, sending and cancelling invitations, applications and vacancy management against real permissions.
- Exercise rehearsal booking and payment, song assignment, setlist editing and gig selection, equipment loadouts and crew assignments, financial transactions and their persistence on staging. Verify calendar records, festival time zones and release status against their destination pages.
- Resolve historical repository lint failures and complete programme-wide regression review. Changed-file ESLint comparison against main found no added diagnostics in included files. Repository exclusions cover the affected pages. This is not a clean repository lint result.
