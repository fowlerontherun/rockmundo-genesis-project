# Phase 4B – shared arrangement persistence candidate

Tracking #5550; #5567 merged.

## Verified against production read-only
songs.id/profile_id/band_id/archived, active character profile status and band_members role fields exist. current_profile_id() resolves the account's active character; get_band_operation_permissions uses active profile membership for authority. No isolated Supabase development branch is available. No production writes performed.

## Implementation
- Append-only arrangement revisions, scoped by current song ownership and variant, with revision conflict checks and serialized writes.
- Private schema, RLS and revoked direct table access; authenticated invoker wrappers delegate to private definer functions that verify active character and song/band authority.
- Server checks bounded JSON, exact role catalogue and legacy aliases, performer membership, live physical/vocal conflicts and rejects equipment IDs. The SQL candidate's role catalogue must be kept in sync with client roster capabilities.
- Explicit shared revision load/save with stale-revision protection, device copy retained as a separate action, non-manager active band members have a read-only view. Missing RPC handled without affecting existing local saves.
- Own songs and original owning bands only. Repertoire covers, named custom variants, VIP gear and authoritative booking snapshots remain subsequent work.

## Release gate
The SQL is intentionally in docs/gigs/sql, not supabase/migrations, and has NOT been executed. Generate migration with Supabase CLI on isolated replay, review and test candidate SQL, run accompanying candidate_test.sql, and seed fixtures for owner/nonowner, same-account different character, manager/member/outsider, archived/transferred song, deleted/inactive profile, stale role, concurrent first saves, stale revisions and variant isolation. Verify actual RPC response and authenticated grants, run advisors, regenerate types and run UI tests. Ensure private schema is not exposed by PostgREST. Verify retention/deletion policy for historical revisions. No recording or gig integrations until this gate passes. Client handles missing RPCs; do not present this PR as released cloud storage.

Eight client Vitest cases and SQL harness added; neither executed in this environment. Prior PR automated Codex review was blocked by usage limits.
