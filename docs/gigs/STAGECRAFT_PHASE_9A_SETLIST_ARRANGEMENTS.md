# Stagecraft Phase 9A – song-by-song setlist arrangement planning

Tracking #5550. Phase 8A (#5584) merged.

## Delivered
- Arrangement planner inside the current enhanced setlist manager, with main and encore ordering.
- Each existing song occurrence uses its persistent setlist item ID, rather than song ID or current position. Reordering preserves its local choices. This does not change existing duplicate-song booking restrictions.
- Live and acoustic variants, roster defaults, original-band device draft and shared revision imports, and custom role selection.
- Role validation, instrument type transitions, vocal changes and unresolved physical instrument identity warnings. Comparisons stop across non-song performance items, invalid drafts and encore breaks.
- Local storage is scoped to active character, band, setlist, occurrence and song. Imported shared revisions retain provenance until edited. No cloud assignment writes.
- Six focused test cases added; not executed in this environment.

## Phase 9B / downstream gate
The existing setlists/setlist_songs catalogue, gig_setlists/gig_setlist_items preparation rows and legacy execution snapshot remain authoritative for booking and gig execution. Do not substitute local plans into finalized lineups. Once Phase 4B server storage is deployed and validated, add authoritative per-occurrence arrangements with server-side lineup permission, roster/role and revision validation, versioned gig snapshot and atomic booking integration. Resolve performer attendance and exact physical gear via authorized inventory and VIP checks. Preserve existing main/encore ordering, performance items, duration and legacy replay compatibility. Phase 10 will prepare equipment manifests from resolved plans; Phase 11 will authoritatively schedule handovers. No database or production changes in Phase 9A.
