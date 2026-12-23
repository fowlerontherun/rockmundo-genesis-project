# Stagecraft phase 3 – owned instrument identity

Tracking #5550. Depends on merged #5551 and #5552.

## Findings
- Current shop inventory uses player_equipment_inventory.id (not equipment_catalog.id). Different owned copies may share a catalogue ID.
- Luthiery uses player_equipment.id, exposed by get_owned_luthiery_equipment_details with explicit instrument_kind, condition and appearance. The existing useCharacterEquipment hook already combines these sources.
- open-blind-box mints player_personal_gear, equipment_items and player_equipment representations of one reward; the opening ledger only stores the personal gear ID. Do not assume separate physical assets or deduplicate by name. Legacy mirrors require authoritative provenance reconciliation and sale/transfer checks before support.
- player_instruments is not established as a physical ownership authority; no assignments against it.
- Equipment references add catalog_inventory. Existing luthiery references use the owned player_equipment row ID. Keep source namespaces distinct.

## Implemented
Read-only projection of existing shop/crafted rows, exact specialist matching and explicit generic role aliases, suggested equipped/default/fallback selection, condition and quality display, crafted appearance and conflict quarantine. Missing or broken preferences can fall back to another compatible instrument or an unresolved provision requirement. Unknown condition is not treated as usable. The Gear inventory tab displays the collection without changing equip state or scoring. No new requests beyond the existing equipment hook.

## Boundaries
Client projection and suggestions are not an authorization or reservation boundary. No VIP writes, no ownership changes, no migration, no song assignment persistence. Server must validate active character, ownership, inventory source, current role, active entitlement, condition, availability and physical uniqueness before resolving any booking. Do not use the client resolution as scoring input. Existing hook still normalizes missing luthiery condition to 100 per RPC; Phase 3 does not alter that legacy behavior.

## Tests and next steps
Eleven Vitest cases cover source separation, identical model copies, crafted bass and appearance, accessories, cross-profile records, duplicate conflicts, defaults, preference fallback, unavailable condition and specialist roles. Full CI/browser verification required. Phase 4 adds song arrangements with versioned persistence and permissions; reconcile blind-box/legacy gear before enabling their exact assignment.
