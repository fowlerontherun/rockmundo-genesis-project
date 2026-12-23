import { STAGE_INSTRUMENTS, type InstrumentId } from '../gig-demo-3d/instrumentCatalog';
import type { EquipmentRef } from './performancePlan';
import { resolveRosterRole } from './rosterCapabilities';

export type OwnedInstrument = {
  ref: EquipmentRef;
  profileId: string;
  catalogId: string;
  instrumentId: InstrumentId;
  name: string;
  condition: number | null;
  quality: number | null;
  equipped: boolean;
  appearance: { colour: string; shapeId: string; finishId: string } | null;
};

export interface InventoryCandidate {
  id: string;
  profile_id: string;
  equipment_id: string;
  inventory_source?: 'catalog' | 'luthiery';
  condition: number | null;
  is_equipped: boolean;
  luthiery?: {
    instrument_kind?: string | null;
    colour: string;
    shape_id: string;
    finish_id: string;
    final_quality: number | null;
  } | null;
  equipment: { name: string; category: string; subcategory: string | null; quality_rating: number | null } | null;
}

export const equipmentRefKey = (ref: EquipmentRef) => JSON.stringify([ref.source, ref.id]);
const normalize = (value: string | null | undefined) => (value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const aliases = new Map<string, InstrumentId>([
  ['guitar','electric_guitar'], ['electric','electric_guitar'], ['lead_guitar','electric_guitar'],
  ['acoustic','acoustic_guitar'], ['classical','classical_guitar'], ['nylon_string_guitar','classical_guitar'],
  ['bass','bass_guitar'], ['electric_bass','bass_guitar'], ['drums','rock_drums'], ['drum_kit','rock_drums'],
  ['keyboard','classical_piano'], ['piano','classical_piano'], ['synthesizer','analog_synth'], ['synth','analog_synth'],
]);
function knownInstrument(value: string | null | undefined): InstrumentId | null {
  const id = normalize(value);
  const candidate = aliases.get(id) ?? id;
  if (!Object.prototype.hasOwnProperty.call(STAGE_INSTRUMENTS, candidate)) return null;
  const instrument = candidate as InstrumentId;
  return STAGE_INSTRUMENTS[instrument].role === 'vocals' ? null : instrument;
}
const rating = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;

/** Only trusted read models should supply input; this is a client projection,
 * not a server ownership check. Never use catalogue IDs as physical IDs.
 * Personal gear and blind-box mirrors intentionally excluded until reconciled. */
export function projectOwnedInstruments(profileId: string, rows: readonly InventoryCandidate[]): OwnedInstrument[] {
  if (!profileId.trim()) return [];
  const unique = new Map<string, OwnedInstrument>();
  const conflicts = new Set<string>();
  for (const row of rows) {
    if (row.profile_id !== profileId || !row.id?.trim() || !row.equipment_id?.trim() || !row.equipment?.name?.trim()) continue;
    let instrumentId: InstrumentId | null;
    let ref: EquipmentRef;
    if (row.inventory_source === 'luthiery') {
      if (!row.luthiery || row.equipment.subcategory !== 'custom_luthiery') continue;
      const kind = normalize(row.luthiery.instrument_kind);
      if (kind !== 'electric_guitar' && kind !== 'electric_bass') continue;
      instrumentId = knownInstrument(kind);
      ref = { source: 'luthiery', id: row.id };
    } else if (row.inventory_source === 'catalog') {
      if (row.equipment.category !== 'instrument') continue;
      instrumentId = knownInstrument(row.equipment.subcategory);
      ref = { source: 'catalog_inventory', id: row.id };
    } else continue;
    if (!instrumentId) continue;
    const item: OwnedInstrument = {
      ref, profileId, catalogId: row.equipment_id, instrumentId, name: row.equipment.name,
      condition: rating(row.condition),
      quality: rating(row.inventory_source === 'luthiery' ? row.luthiery?.final_quality : row.equipment.quality_rating),
      equipped: row.is_equipped === true,
      appearance: row.inventory_source === 'luthiery' && row.luthiery ? {
        colour: row.luthiery.colour, shapeId: row.luthiery.shape_id, finishId: row.luthiery.finish_id,
      } : null,
    };
    const key = equipmentRefKey(ref);
    const previous = unique.get(key);
    if (previous && JSON.stringify(previous) !== JSON.stringify(item)) conflicts.add(key);
    else unique.set(key,item);
  }
  return [...unique.entries()].filter(([key]) => !conflicts.has(key)).map(([,item])=>item)
    .sort((a,b)=>a.name.localeCompare(b.name) || equipmentRefKey(a.ref).localeCompare(equipmentRefKey(b.ref)));
}

const genericRoleMatches = new Map<string, readonly InstrumentId[]>([
  ['rhythm_guitar',['electric_guitar','acoustic_guitar','classical_guitar','12_string_guitar']],
  ['lead_guitar',['electric_guitar','acoustic_guitar']],
  ['guitar',['electric_guitar','acoustic_guitar','classical_guitar','12_string_guitar']],
  ['bass',['bass_guitar','upright_bass']],
  ['drums',['rock_drums','jazz_drums','electronic_drums']],
  ['keys',['classical_piano','jazz_piano','rhodes','wurlitzer','hammond_organ','analog_synth','digital_synth']],
  ['keyboard',['classical_piano','jazz_piano','rhodes','wurlitzer','hammond_organ','analog_synth','digital_synth']],
  ['keyboards',['classical_piano','jazz_piano','rhodes','wurlitzer','hammond_organ','analog_synth','digital_synth']],
  ['synth',['analog_synth','digital_synth']],
]);
export function compatibleOwnedInstruments(profileId: string, role: string, items: readonly OwnedInstrument[]): OwnedInstrument[] {
  const option = resolveRosterRole(role);
  if (!option || option.kind !== 'instrument') return [];
  const matches = genericRoleMatches.get(normalize(role)) ?? [option.instrumentId];
  return items.filter(item => item.profileId === profileId && matches.includes(item.instrumentId));
}

export type DraftEquipmentResolution =
  | { status: 'preferred' | 'equipped_default' | 'owned_fallback'; item: OwnedInstrument; preferenceUnavailable: boolean }
  | { status: 'provided_required'; item: null; preferenceUnavailable: boolean };

/** Suggest a usable item, not an authoritative gig reservation. No VIP check
 * here: callers must not pass a premium preference without server approval. */
export function suggestOwnedInstrument(
  profileId: string, role: string, items: readonly OwnedInstrument[], preference?: EquipmentRef,
): DraftEquipmentResolution {
  const eligible = compatibleOwnedInstruments(profileId, role, items)
    .filter(item => item.condition !== null && item.condition > 0);
  const preferred = preference && eligible.find(item => equipmentRefKey(item.ref) === equipmentRefKey(preference));
  if (preferred) return { status: 'preferred', item: preferred, preferenceUnavailable: false };
  const sorted = [...eligible].sort((a,b)=>Number(b.equipped)-Number(a.equipped) ||
    (b.condition ?? 0)-(a.condition ?? 0) || equipmentRefKey(a.ref).localeCompare(equipmentRefKey(b.ref)));
  const first = sorted[0];
  if (!first) return { status: 'provided_required', item: null, preferenceUnavailable: !!preference };
  return { status: first.equipped ? 'equipped_default' : 'owned_fallback', item: first, preferenceUnavailable: !!preference };
}
