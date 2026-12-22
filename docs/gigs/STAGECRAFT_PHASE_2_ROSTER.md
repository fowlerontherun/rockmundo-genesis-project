# Stagecraft Phase 2 – roster capabilities

Tracking: #5550. Depends on merged #5551.

- Project existing active band membership, instrument_role, instrument_roles and vocal_role into song-level choices. No new roster table or role mutation.
- Resolve exact instrument catalogue IDs and names plus explicit legacy aliases. Unknown roles are reported instead of being turned into generic guitars. Skill slugs are candidate tier identifiers derived from the existing catalogue, not verified skill levels or XP awards. Generic labels map to representative stage instruments until exact equipment is resolved.
- Preserve primary roles, allow declared secondary instruments on subsequent songs, support lead and backing vocals independently, and respect an explicit None vocal default. Studio overdubs can combine instruments and vocals; live structural checks limit simultaneous instruments and reject continuous singing while playing wind/brass instruments.
- Draft plans do not establish attendance, consent, ownership, VIP eligibility or booking authority. Roster checks must be combined with Phase 1 structural validation, later server-side checks and immutable snapshots. NPC fallback identities are local draft IDs; authoritative identity mapping must precede persistence.
- The band objectives and lineups workspace reads existing role fields and shows current capability options and suggested defaults separately from finalised gig lineups. No historical assignment or existing mutation is changed.
- Twelve new Vitest cases cover legacy and specialist roles, multiple roles, inactive members, missing-profile touring members, duplicate roster records, valid song switches and incompatible choices.
- Next: audit actual physical gear identity across inventory, equipment catalog, personal gear and luthiery. Implement authoritative equipment resolver before VIP persistence or scoring. Arrangement editor and recording/live integration remain later phases.

No database migration, production deployment, scoring or XP modification. CI and browser verification required.
