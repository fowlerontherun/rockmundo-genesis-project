# Stagecraft Phase 10A – equipment manifest preparation

Tracking #5550. Phase 9A #5588 merged.

The setlist planner now exposes a packing preview over its saved occurrence drafts and roster defaults. It preserves main/encore occurrences, skips invalid arrangements, resolves the current character's compatible instruments using owned inventory and active VIP song preferences, deduplicates the same physical row across songs and preserves distinct copies of the same catalogue model. Unknown inventory, provided equipment required, and unavailable saved preferences are distinct states. Other musicians' rows report role requirements only; their ownership and location are not inferred or queried. Original-band preferences are used only for matching songs. Seven unit tests added, not executed.

## Existing logistics audit

- Tour HQ already has a server-owned tour_equipment_manifest, tour crew schedules and versioned, idempotent operations RPCs; see docs/tours/E1_TOUR_HQ_LIVE.md and migration 20260712120005_tour_operations_multi_gig_management.sql.
- Gig VIP Concierge books character travel and reminds players, including newer travel-priority fixes in migration 20261205185100_prioritize_vip_gig_concierge.sql. A character ticket is not proof of instrument shipment.
- Do not duplicate Tour HQ's ledger or create a parallel payment path.

## Phase 10B activation requirements

After authoritative arrangement and gear preferences are validated and deployed, resolve immutable per-gig occurrence plans and physical inventory refs under server permissions. Reuse the tour operations authority to associate needed equipment with journey legs, owner, arrival window, venue storage and actual transport availability. A verified location/arrival receipt is required to mark gear available. Distinguish personal carry, crew/vehicle cargo, venue-provided and unavailable gear; no fabricated capacity, weight or cost. Recheck entitlement, ownership, condition, conflicts, consent and availability; retain already booked snapshots, allow safe replacement or venue gear when valid, and never cancel a gig solely because a premium preference cannot be met. Concierge should use existing travel decisions and idempotent cost/booking contracts, never infer consent to a new shipment or silently charge. Free players retain ordinary transport and reminders. Test sold/broken gear, duplicated inventory aliases, late arrival, expiry, repeat booking and cross-character scope.

This PR does not reserve, ship or charge for instruments, modify Tour HQ, change current travel, create live manifests or update gameplay. No production database changes.
