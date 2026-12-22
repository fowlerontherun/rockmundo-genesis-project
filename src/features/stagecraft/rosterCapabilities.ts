import { STAGE_INSTRUMENTS, type InstrumentId } from '../gig-demo-3d/instrumentCatalog';
import { STAGECRAFT_SCHEMA_VERSION, type PerformancePart, type SongPerformancePlan } from './performancePlan';

export interface RosterMember {
  id: string;
  profile_id: string | null;
  instrument_role?: string | null;
  instrument_roles?: readonly string[] | null;
  vocal_role?: string | null;
  member_status?: string | null;
}
export interface RoleOption {
  role: string;
  kind: 'instrument' | 'vocal';
  instrumentId: InstrumentId;
  skillSlugs: readonly string[];
  canSingSimultaneously: boolean;
}
export interface PerformerCapabilities {
  performerId: string;
  options: RoleOption[];
  defaultRoles: RoleOption[];
  unsupportedRoles: string[];
}
const key = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const catalog = Object.entries(STAGE_INSTRUMENTS) as [InstrumentId, typeof STAGE_INSTRUMENTS[InstrumentId]][];
const exact = new Map(catalog.flatMap(([id, spec]) => [[key(id), id], [key(spec.label), id]] as [string, InstrumentId][]));
const aliases: Record<string, InstrumentId> = {
  guitar: 'electric_guitar', guitarist: 'electric_guitar', lead_guitar: 'electric_guitar', rhythm_guitar: 'electric_guitar',
  bass: 'bass_guitar', bassist: 'bass_guitar', double_bass: 'upright_bass',
  drums: 'rock_drums', drummer: 'rock_drums', drum_kit: 'rock_drums',
  keys: 'classical_piano', keyboard: 'classical_piano', keyboards: 'classical_piano', piano: 'classical_piano', pianist: 'classical_piano',
  synth: 'analog_synth', synthesizer: 'analog_synth', dj: 'turntablism', dj_scratching: 'turntablism',
  percussion: 'latin_percussion', saxophone: 'alto_sax',
  vocals: 'vocal_performance', vocal: 'vocal_performance', lead_vocals: 'vocal_performance',
  backing_vocals: 'vocal_performance', singer: 'vocal_performance', singing: 'vocal_performance',
  basic_singing: 'vocal_performance', basic_rapping: 'rapping', rap: 'rapping',
};
const noRole = (value: string) => ['','none','unassigned','other'].includes(key(value));

/** Exact catalogue labels/IDs and explicit legacy aliases only: no substring
 * matching, managerial roles or fabricated skills. Generic roles use the
 * catalogue's conventional stage family, not proof of a specific owned item. */
export function resolveRosterRole(raw: string): RoleOption | null {
  const role = raw.trim();
  const normalized = key(role);
  const id = exact.get(normalized) ?? aliases[normalized];
  if (!id || !Object.prototype.hasOwnProperty.call(STAGE_INSTRUMENTS, id)) return null;
  const spec = STAGE_INSTRUMENTS[id];
  return {
    role,
    kind: spec.family === 'voice' ? 'vocal' : 'instrument',
    instrumentId: id,
    skillSlugs: ['basic', 'professional', 'mastery'].map(tier => 'instruments_' + tier + '_' + id),
    // Wind/brass and other mouth-played instruments require alternating parts,
    // not simultaneous continuous singing in the initial live model.
    canSingSimultaneously: !['woodwind', 'brass'].includes(spec.role),
  };
}
const vocalRole = (raw: string): RoleOption | null => {
  const value = key(raw);
  if (['lead', 'lead_vocals', 'vocals', 'vocal', 'singing', 'singer'].includes(value)) return resolveRosterRole('Lead Vocals');
  if (['backing', 'backing_vocals', 'backup_vocals', 'background_vocals', 'harmony'].includes(value)) return resolveRosterRole('Backing Vocals');
  return null;
};

/** Draft-only projection of an already-authorized roster. NPC membership IDs
 * remain distinct from real profile IDs; attendance is not inferred. */
export function getPerformerCapabilities(member: RosterMember): PerformerCapabilities | null {
  if (member.member_status && member.member_status !== 'active') return null;
  const performerId = member.profile_id || (member.id ? 'member:' + member.id : '');
  if (!performerId) return null;
  const primary = member.instrument_role?.trim() ?? '';
  const stored = [primary, ...(member.instrument_roles ?? [])].filter(role => !noRole(role));
  const options: RoleOption[] = [];
  const unsupportedRoles: string[] = [];
  const add = (option: RoleOption) => {
    if (!options.some(existing => key(existing.role) === key(option.role))) options.push(option);
  };
  for (const role of stored) {
    const option = resolveRosterRole(role);
    if (option) add(option);
    else if (!unsupportedRoles.includes(role)) unsupportedRoles.push(role);
  }
  const explicitVocal = member.vocal_role?.trim() ?? '';
  const vocal = vocalRole(explicitVocal);
  if (vocal) add(vocal);
  else if (!noRole(explicitVocal)) unsupportedRoles.push(explicitVocal);
  const defaultRoles: RoleOption[] = [];
  const primaryOption = primary ? resolveRosterRole(primary) : options.find(o => o.kind === 'instrument');
  if (primaryOption?.kind === 'instrument') defaultRoles.push(primaryOption);
  // An explicit vocal setting wins over a legacy vocal instrument label.
  const defaultVocal = explicitVocal ? vocal : primaryOption?.kind === 'vocal' ? primaryOption : null;
  if (defaultVocal && (!primaryOption || primaryOption.canSingSimultaneously)) defaultRoles.push(defaultVocal);
  return { performerId, options, defaultRoles, unsupportedRoles };
}

/** A suggested arrangement, never a booked/finalized lineup. Secondary
 * instruments are available choices but not silently added to every song. */
export function suggestDefaultSongPlan(songId: string, roster: readonly RosterMember[]): SongPerformancePlan {
  const parts: PerformancePart[] = [];
  const seen = new Set<string>();
  for (const member of roster) {
    const capability = getPerformerCapabilities(member);
    if (!capability || seen.has(capability.performerId)) continue;
    seen.add(capability.performerId);
    for (const option of capability.defaultRoles) parts.push({
      id: JSON.stringify([capability.performerId, option.kind]),
      performerId: capability.performerId, role: option.role, kind: option.kind,
    });
  }
  return { schemaVersion: STAGECRAFT_SCHEMA_VERSION, songId, parts };
}

export type RosterPlanIssue = {
  code: 'performer_not_in_roster' | 'role_not_available' | 'incompatible_live_vocals';
  performerId: string;
  partId?: string;
};

/** Validate draft choices against roster capabilities. Structural validation,
 * consent, finalised attendance and server permissions remain separate gates. */
export function validateRosterSongPlan(
  plan: SongPerformancePlan, roster: readonly RosterMember[], mode: 'studio' | 'live',
): RosterPlanIssue[] {
  const capabilities = new Map<string, PerformerCapabilities>();
  for (const member of roster) {
    const capability = getPerformerCapabilities(member);
    if (capability && !capabilities.has(capability.performerId)) capabilities.set(capability.performerId, capability);
  }
  const issues: RosterPlanIssue[] = [];
  const vocalPerformers = new Set(plan.parts.filter(p => p.kind === 'vocal').map(p => p.performerId));
  for (const part of plan.parts) {
    const capability = capabilities.get(part.performerId);
    if (!capability) {
      issues.push({ code: 'performer_not_in_roster', performerId: part.performerId, partId: part.id });
      continue;
    }
    const selected = capability.options.find(option => option.kind === part.kind && key(option.role) === key(part.role));
    if (!selected) {
      issues.push({ code: 'role_not_available', performerId: part.performerId, partId: part.id });
      continue;
    }
    if (mode === 'live' && selected.kind === 'instrument' && !selected.canSingSimultaneously && vocalPerformers.has(part.performerId))
      issues.push({ code: 'incompatible_live_vocals', performerId: part.performerId, partId: part.id });
  }
  return issues;
}
