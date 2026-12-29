export const LIVE_SETUP_WEIGHTS = {
  equipment: 0.6,
  crew: 0.4,
} as const;

export const PERFORMANCE_CREW_ROLES = [
  'Front of House Engineer',
  'Lighting Director',
  'Road Crew Chief',
  'Backline Technician',
] as const;

const PERFORMANCE_CREW_ROLE_ALIASES = new Set([
  ...PERFORMANCE_CREW_ROLES,
  'sound_engineer',
  'lighting_engineer',
  'stage_manager',
  'guitar_technician',
  'drum_technician',
  'keyboard_technician',
  'stage_crew',
]);

export type LiveSetupStatus = 'ready' | 'warning' | 'critical';
export type EquipmentSelectionMode = 'selected' | 'automatic' | 'baseline' | 'recorded_loadout';

export interface LiveSetupInput {
  equipmentQuality: number;
  crewSkill: number;
  venueCapacity?: number | null;
}

export interface LiveSetupResult {
  score: number;
  equipmentScore: number;
  crewScore: number;
  rating: string;
  status: LiveSetupStatus;
  venueTarget: { target: number; label: string };
  gap: number;
  recommendation: string;
}

export interface BandStageEquipmentLike {
  id?: string | null;
  equipment_type?: string | null;
  quality_rating?: number | null;
  condition_rating?: number | null;
  is_active?: boolean | null;
}

export interface BandEquipmentResolution {
  score: number;
  selectionMode: EquipmentSelectionMode;
  selectedCount: number;
  ownedCount: number;
  selectedIds: string[];
}

export interface MemberInstrumentLike {
  quality_score?: number | null;
  condition_score?: number | null;
  reliability_score?: number | null;
  is_primary?: boolean | null;
  is_spare?: boolean | null;
}

export interface CombinedEquipmentResolution extends BandEquipmentResolution {
  bandEquipmentScore: number;
  memberInstrumentScore: number | null;
  memberInstrumentCount: number;
}

const clamp = (value: number) => Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));

export function isPerformanceCrewRole(role?: string | null): boolean {
  if (!role) return false;
  return PERFORMANCE_CREW_ROLE_ALIASES.has(role);
}

export function getEquipmentEffectiveQuality(item: BandStageEquipmentLike): number {
  const quality = clamp(Number(item.quality_rating ?? 40));
  const condition = clamp(Number(item.condition_rating ?? 70));
  // Quality remains the main factor while maintenance now has a meaningful, bounded effect.
  return Math.round(quality * 0.75 + condition * 0.25);
}

/**
 * Resolve the shared Band Equipment that contributes to Live Setup.
 * - Explicitly selected (`is_active`) equipment always wins.
 * - Existing bands with no selection automatically use the best item of each equipment type.
 * - No owned equipment falls back to the historic 40/100 baseline.
 */
export function resolveBandEquipment(rows: BandStageEquipmentLike[] | null | undefined): BandEquipmentResolution {
  const equipment = rows || [];
  if (equipment.length === 0) {
    return { score: 40, selectionMode: 'baseline', selectedCount: 0, ownedCount: 0, selectedIds: [] };
  }

  const explicitlySelected = equipment.filter((item) => Boolean(item.is_active));
  let chosen: BandStageEquipmentLike[];
  let selectionMode: EquipmentSelectionMode;

  if (explicitlySelected.length > 0) {
    chosen = explicitlySelected;
    selectionMode = 'selected';
  } else {
    const bestByType = new Map<string, BandStageEquipmentLike>();
    equipment.forEach((item, index) => {
      const type = String(item.equipment_type || `equipment-${index}`).toLowerCase();
      const current = bestByType.get(type);
      if (!current || getEquipmentEffectiveQuality(item) > getEquipmentEffectiveQuality(current)) {
        bestByType.set(type, item);
      }
    });
    chosen = [...bestByType.values()];
    selectionMode = 'automatic';
  }

  const score = chosen.length > 0
    ? Math.round(chosen.reduce((sum, item) => sum + getEquipmentEffectiveQuality(item), 0) / chosen.length)
    : 40;

  return {
    score,
    selectionMode,
    selectedCount: chosen.length,
    ownedCount: equipment.length,
    selectedIds: chosen.map((item) => item.id).filter((id): id is string => Boolean(id)),
  };
}

export interface GigStageLoadoutRow {
  band_stage_equipment_id?: string | null;
  is_primary?: boolean | null;
  is_spare?: boolean | null;
}

/** The catalogue's production departments. Missing gear uses house equipment,
 * not an automatic cancellation or a perfect score. Extras cannot substitute
 * for front-of-house sound, mixing or performer monitoring. */
export const STAGE_DEPARTMENT_WEIGHTS = {
  audienceSound: 0.35,
  mixing: 0.25,
  monitoring: 0.25,
  lighting: 0.15,
} as const;
type StageDepartment = keyof typeof STAGE_DEPARTMENT_WEIGHTS;
const STAGE_DEPARTMENTS: Record<StageDepartment, readonly string[]> = {
  audienceSound: ['pa', 'pa_system', 'pa_speaker', 'speaker', 'line_array', 'subwoofer'],
  mixing: ['mixer', 'mixing', 'mixing_console', 'mixing_table'],
  monitoring: ['monitor', 'stage_monitor', 'iem', 'in_ear_monitor'],
  lighting: ['lights', 'lighting', 'moving_head', 'par_light', 'strobe'],
};
const HOUSE_EQUIPMENT_SCORE = 40;

// Simulated kW estimates, not manufacturer electrical ratings.
// Keep separate from venues.electrical_capacity (legacy abstract score).
export const STAGE_POWER_DRAW_KW: Readonly<Record<string, number>> = Object.freeze({
  pa: 2.5, pa_system: 2.5, pa_speaker: 2.5, speaker: 2.5,
  line_array: 6, subwoofer: 2, mixer: 0.3, mixing: 0.3,
  mixing_console: 0.3, mixing_table: 0.3, monitor: 0.6, stage_monitor: 0.6,
  iem: 0.1, in_ear_monitor: 0.1, lights: 1, lighting: 1,
  moving_head: 1.2, par_light: 0.4, strobe: 0.8, fog: 1.5, hazer: 0.7,
  effects: 0.5, wireless_mic: 0.1, wireless_guitar: 0.1, di_box: 0, cable: 0,
});

export function getVenueStagePowerBudgetKw(capacity?: number | null): number | null {
  if (capacity == null || !Number.isFinite(capacity) || capacity <= 0) return null;
  if (capacity <= 150) return 5;
  if (capacity <= 500) return 15;
  if (capacity <= 1500) return 35;
  if (capacity <= 5000) return 60;
  if (capacity <= 20000) return 150;
  if (capacity <= 60000) return 350;
  return 500;
}

export interface StagePowerCompatibility {
  estimatedDrawKw: number;
  budgetKw: number | null;
  utilisationPercent: number | null;
  effectiveness: number;
  overloaded: boolean;
  unknownItemCount: number;
}

function getStagePowerCompatibility(
  selected: BandStageEquipmentLike[],
  venueCapacity?: number | null,
): StagePowerCompatibility {
  let unknownItemCount = 0;
  let estimatedDrawKw = 0;
  for (const item of selected) {
    const type = String(item.equipment_type ?? '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(STAGE_POWER_DRAW_KW, type)) {
      unknownItemCount++;
      estimatedDrawKw += 0.25;
    } else {
      estimatedDrawKw += STAGE_POWER_DRAW_KW[type];
    }
  }
  estimatedDrawKw = Math.round(estimatedDrawKw * 100) / 100;
  const budgetKw = getVenueStagePowerBudgetKw(venueCapacity);
  const overloaded = budgetKw != null && estimatedDrawKw > budgetKw;
  return {
    estimatedDrawKw,
    budgetKw,
    utilisationPercent: budgetKw == null ? null : Math.round(estimatedDrawKw / budgetKw * 100),
    effectiveness: overloaded ? budgetKw! / estimatedDrawKw : 1,
    overloaded,
    unknownItemCount,
  };
}

export interface GigStageEquipmentResolution extends BandEquipmentResolution {
  power: StagePowerCompatibility;
  departmentScores: Record<StageDepartment, number>;
  coveredDepartments: number;
}

/** A broken item cannot retain most of its purchase quality. Keep the
 * historic condition blend above 40, taper below 40, and score zero at 0. */
function getUsableStageQuality(item: BandStageEquipmentLike): number {
  const condition = clamp(Number(item.condition_rating ?? 70));
  return Math.round(getEquipmentEffectiveQuality(item) * Math.min(1, condition / 40));
}

/** Match the completion wear receipt's recorded > active > automatic order.
 * Only IDs present in this band's server-fetched inventory are eligible.
 * Personal-only, rental-only and spare-only loadouts keep the legacy fallback.
 * No personal instrument score is added to this 12% contribution. */
export function resolveGigStageEquipment(
  rows: BandStageEquipmentLike[] | null | undefined,
  loadout: GigStageLoadoutRow[] | null | undefined,
  venueCapacity?: number | null,
): GigStageEquipmentResolution {
  const equipment = rows ?? [];
  const ids = new Set((loadout ?? [])
    .filter(row => row.is_primary === true && row.is_spare !== true)
    .map(row => row.band_stage_equipment_id)
    .filter((id): id is string => Boolean(id)));
  const recorded = equipment.filter(item => item.id != null && ids.has(item.id));
  const fallback = resolveBandEquipment(equipment);
  const selection = recorded.length ? {
    score: 0,
    selectionMode: 'recorded_loadout' as const,
    selectedCount: recorded.length,
    ownedCount: equipment.length,
    selectedIds: recorded.map(item => item.id).filter((id): id is string => Boolean(id)),
  } : fallback;
  // Persisted inventory always has IDs; the fallback for legacy pure callers
  // without IDs is intentionally limited to rows selected by the old rule.
  const selected = recorded.length ? recorded : equipment.filter(item =>
    item.id != null && selection.selectedIds.includes(item.id));
  const power = getStagePowerCompatibility(selected, venueCapacity);
  const departmentScores = {} as Record<StageDepartment, number>;
  let coveredDepartments = 0;
  let weighted = 0;
  for (const department of Object.keys(STAGE_DEPARTMENT_WEIGHTS) as StageDepartment[]) {
    const matching = selected.filter(item => STAGE_DEPARTMENTS[department].includes(
      String(item.equipment_type ?? '').trim().toLowerCase()));
    if (matching.length) coveredDepartments++;
    const score = matching.length
      ? Math.round(Math.max(...matching.map(getUsableStageQuality)) * power.effectiveness)
      : HOUSE_EQUIPMENT_SCORE;
    departmentScores[department] = score;
    weighted += score * STAGE_DEPARTMENT_WEIGHTS[department];
  }
  return { ...selection, score: Math.round(weighted), departmentScores, coveredDepartments, power };
}

export function getMemberInstrumentEffectiveScore(item: MemberInstrumentLike): number {
  const quality = clamp(Number(item.quality_score ?? 0));
  const condition = clamp(Number(item.condition_score ?? 100));
  const snapshotted = Number(item.reliability_score);
  if (Number.isFinite(snapshotted)) return Math.round(clamp(snapshotted));
  return Math.round(quality * 0.45 + condition * 0.55);
}

export function combineBandAndMemberEquipment(
  band: BandEquipmentResolution,
  memberItems: MemberInstrumentLike[] | null | undefined,
): CombinedEquipmentResolution {
  const selected = (memberItems ?? []).filter(item => item.is_primary !== false && !item.is_spare);
  const memberInstrumentScore = selected.length
    ? Math.round(selected.reduce((sum, item) => sum + getMemberInstrumentEffectiveScore(item), 0) / selected.length)
    : null;
  const score = memberInstrumentScore == null
    ? band.score
    : Math.round(clamp(band.score * 0.75 + memberInstrumentScore * 0.25));
  return {
    ...band,
    score,
    bandEquipmentScore: band.score,
    memberInstrumentScore,
    memberInstrumentCount: selected.length,
  };
}

export function getVenueLiveSetupTarget(capacity?: number | null): { target: number; label: string } {
  const safeCapacity = Math.max(0, Number(capacity || 0));
  if (safeCapacity <= 150) return { target: 45, label: 'Basic' };
  if (safeCapacity <= 500) return { target: 60, label: 'Touring' };
  if (safeCapacity <= 1_500) return { target: 70, label: 'Professional' };
  if (safeCapacity <= 5_000) return { target: 82, label: 'Elite' };
  return { target: 90, label: 'World Class' };
}

function getRating(score: number): string {
  if (score >= 90) return 'World Class';
  if (score >= 80) return 'Excellent';
  if (score >= 65) return 'Good';
  if (score >= 50) return 'Developing';
  return 'Needs Work';
}

export function calculateLiveSetup(input: LiveSetupInput): LiveSetupResult {
  const equipmentScore = Math.round(clamp(input.equipmentQuality));
  const crewScore = Math.round(clamp(input.crewSkill));
  const score = Math.round(
    equipmentScore * LIVE_SETUP_WEIGHTS.equipment + crewScore * LIVE_SETUP_WEIGHTS.crew,
  );
  const venueTarget = getVenueLiveSetupTarget(input.venueCapacity);
  const gap = score - venueTarget.target;

  let status: LiveSetupStatus = 'ready';
  if (gap < -15) status = 'critical';
  else if (gap < 0) status = 'warning';

  let recommendation = 'Your live setup is suitable for this size of show.';
  if (status !== 'ready') {
    if (equipmentScore + 5 < crewScore) {
      recommendation = 'Upgrade or repair your shared stage equipment first.';
    } else if (crewScore + 5 < equipmentScore) {
      recommendation = 'Improve your Show Crew first, especially sound and stage roles.';
    } else {
      recommendation = 'Improve both shared equipment and Show Crew before larger shows.';
    }
  }

  return {
    score,
    equipmentScore,
    crewScore,
    rating: getRating(score),
    status,
    venueTarget,
    gap,
    recommendation,
  };
}
