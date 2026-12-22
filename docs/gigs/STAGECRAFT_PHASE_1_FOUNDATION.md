# Stagecraft – Phase 1 foundation

Tracking issue: #5550.

## Main-branch audit
- Generated Supabase types already contain band_members.instrument_role, instrument_roles and vocal_role. BandRosterCore calls update_band_member_roles; reuse this rather than introduce a duplicate role table. Management role remains distinct from musical roles.
- src/data/bandPerformanceRoles.ts derives instrument choices from skill definitions. Reuse the registry and existing recording role normalisation; do not invent a conflicting catalogue.
- InventoryManager and generated types expose player_personal_gear and player_instruments. Luthiery stage RPCs already exist (get_equipped_stage_luthiery_instruments and save_gig_member_luthiery_loadout). Audit links between physical gear records before allowing per-song selections; never assume two representations are separate instruments.
- complete-recording-sessions currently falls back to a single instrument_role/role per band member. Existing recording_sessions.recording_credits, session_data and outcome metadata are suitable integration points. Keep legacy outcomes unchanged.
- useBandObjectivesAndLineups uses gig_performers and gig_lineup_state, with server finalisation. Extend the existing finalised lineup, not a second attendance authority.
- gig_setlist_items includes position and song_id, and the repo already has booked-gig setlist snapshot fallbacks. Key gig arrangements by setlist occurrence (not only song ID).
- gig_song_performances stores song-level results; add part-level contributions only once authoritative snapshots exist.
- gig_viewer_replays is versioned and the shared GigStage3D/ConcertScene uses a replay clock. All new handoffs should be deterministic replay events; viewer must not write inventory, XP or outcomes.

## Phase 1 contract
The isolated performancePlan module models song-level parts and equipment references, validates physical role conflicts and derives deterministic transition candidates. Studio overdubbing is permitted; live musicians can play one physical instrument plus one vocal part. References distinguish inventory sources, but are not yet canonical physical identity or proof of ownership. Missing equipment must be resolved before scheduling a handoff. Transition candidates are not authoritative events. There is intentionally no caller integration, migration, entitlement check or scoring change in this PR.

## Persistence design gate (next migration PR)
1. Inspect live-compatible table definitions, existing migrations, RLS and authoritative gear ownership / repertoire / VIP checks. Reuse existing role fields, recording credits and gig lineup authority.
2. Create versioned arrangement records and parts linked to songs and the owning band/profile or permitted repertoire scope. Use immutable revisions for bookings; no fake legacy recording credits. Model planned assignments separately from actual attendance/contributions.
3. Add owner-only preferences for an exact physical instrument per part, with canonical inventory mapping, active VIP validation on mutation and future snapshot resolution; retain dormant preferences on expiry.
4. Require server-side checks for role eligibility, performer consent/membership, song rights, gear ownership/compatibility, availability and entitlement. RLS default deny; grants only to intended roles; no direct client writes to outcomes or snapshots.
5. Capture resolved arrangement, equipment attributes and appearance as immutable recording/gig snapshots. Do not rewrite them when a song, role, subscription or instrument changes. Preserve replay version compatibility.
6. Make a versioned rollout flag, migration replay, RLS adversarial tests, generated types and idempotent completion tests prerequisites to enabling live paths.

## Next implementation
Phase 2: map the actual multi-role roster and vocal role to song-level choices, preserving all current aliases and legacy defaults. Then unify gear identity before persisting VIP choices. Use the existing UI V2 navigation and components.

## Validation
New Vitest cases cover structural conflicts, studio overdubs, guitar + vocals, consecutive guitar/keyboard transitions, unresolved equipment, role-only changes, instrument source separation and stable ordering. Full CI, integration, migration and browser validation remain pending. No production database changes.
