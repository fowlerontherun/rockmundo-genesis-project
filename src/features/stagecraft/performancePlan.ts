/** Versioned draft contract. Not an authorization or scoring boundary. */
export const STAGECRAFT_SCHEMA_VERSION = 1 as const;

export type EquipmentRef = Readonly<{
  source: 'personal_gear' | 'player_instrument' | 'catalog_inventory' | 'luthiery' | 'provided';
  id: string;
}>;

export type PerformancePart = Readonly<{
  id: string;
  performerId: string;
  role: string;
  kind: 'instrument' | 'vocal';
  equipment?: EquipmentRef;
}>;

export type SongPerformancePlan = Readonly<{
  schemaVersion: typeof STAGECRAFT_SCHEMA_VERSION;
  songId: string;
  parts: readonly PerformancePart[];
}>;

export type PlanIssue = Readonly<{
  code: 'invalid_identity' | 'duplicate_part' | 'multiple_live_instruments' |
    'multiple_live_vocals' | 'shared_live_equipment' | 'invalid_equipment';
  partId?: string;
  performerId?: string;
}>;

const nonempty = (value: string) => value.trim().length > 0;
const equipmentKey = (ref: EquipmentRef) => JSON.stringify([ref.source, ref.id]);

/** Structural checks only. Server must separately authorize roles, ownership,
 * entitlement, attendance, availability and inventory aliases. */
export function validatePerformancePlan(
  plan: SongPerformancePlan, mode: 'studio' | 'live',
): PlanIssue[] {
  const issues: PlanIssue[] = [];
  const ids = new Set<string>();
  const counts = new Map<string, { instrument: number; vocal: number }>();
  const owners = new Map<string, string>();
  if (!nonempty(plan.songId)) issues.push({ code: 'invalid_identity' });
  for (const part of plan.parts) {
    const detail = { partId: part.id, performerId: part.performerId };
    if (![part.id, part.performerId, part.role].every(nonempty))
      issues.push({ code: 'invalid_identity', ...detail });
    if (ids.has(part.id)) issues.push({ code: 'duplicate_part', ...detail });
    ids.add(part.id);
    if (part.equipment && (!nonempty(part.equipment.id) || part.kind !== 'instrument'))
      issues.push({ code: 'invalid_equipment', ...detail });
    if (mode !== 'live') continue;
    const count = counts.get(part.performerId) ?? { instrument: 0, vocal: 0 };
    count[part.kind]++;
    counts.set(part.performerId, count);
    if (count.instrument > 1 && part.kind === 'instrument')
      issues.push({ code: 'multiple_live_instruments', ...detail });
    if (count.vocal > 1 && part.kind === 'vocal')
      issues.push({ code: 'multiple_live_vocals', ...detail });
    if (part.kind === 'instrument' && part.equipment) {
      const key = equipmentKey(part.equipment);
      const previous = owners.get(key);
      if (previous !== undefined && previous !== part.performerId)
        issues.push({ code: 'shared_live_equipment', ...detail });
      owners.set(key, part.performerId);
    }
  }
  return issues;
}

export type InstrumentTransition = Readonly<{
  performerId: string;
  from: PerformancePart | null;
  to: PerformancePart | null;
  kind: 'collect' | 'deliver' | 'exchange' | 'role_change' | 'resolve_equipment';
}>;

/** Compare adjacent, resolved song plans. No timing, wear, or rewards are
 * generated here. Missing IDs are not evidence of an identical instrument. */
export function planInstrumentTransitions(
  previous: SongPerformancePlan, next: SongPerformancePlan,
): InstrumentTransition[] {
  if (validatePerformancePlan(previous, 'live').length || validatePerformancePlan(next, 'live').length)
    throw new Error('invalid_live_performance_plan');
  const instruments = (plan: SongPerformancePlan) => new Map(
    plan.parts.filter(part => part.kind === 'instrument').map(part => [part.performerId, part]),
  );
  const before = instruments(previous);
  const after = instruments(next);
  const result: InstrumentTransition[] = [];
  for (const performerId of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const from = before.get(performerId) ?? null;
    const to = after.get(performerId) ?? null;
    let kind: InstrumentTransition['kind'];
    if (!from) kind = 'deliver';
    else if (!to) kind = 'collect';
    else if (!from.equipment || !to.equipment) kind = 'resolve_equipment';
    else if (equipmentKey(from.equipment) !== equipmentKey(to.equipment)) kind = 'exchange';
    else if (from.role !== to.role) kind = 'role_change';
    else continue;
    result.push({ performerId, from, to, kind });
  }
  return result;
}
