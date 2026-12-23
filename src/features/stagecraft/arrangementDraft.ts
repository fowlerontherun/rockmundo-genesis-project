import { STAGECRAFT_SCHEMA_VERSION, validatePerformancePlan, type PerformancePart, type SongPerformancePlan } from './performancePlan';
import { getPerformerCapabilities, suggestDefaultSongPlan, validateRosterSongPlan, type RosterMember } from './rosterCapabilities';

export const ARRANGEMENT_VARIANTS = ['studio', 'live', 'acoustic'] as const;
export type ArrangementVariant = typeof ARRANGEMENT_VARIANTS[number];
export type ArrangementDraft = { variant: ArrangementVariant; plan: SongPerformancePlan };
export type DraftScope = { profileId: string; songId: string; bandId: string | null };
export const arrangementMode = (variant: ArrangementVariant) => variant === 'studio' ? 'studio' : 'live';
export const draftStorageKey = (scope: DraftScope, variant: ArrangementVariant) =>
  'rockmundo:stagecraft:draft:v1:' + JSON.stringify([scope.profileId, scope.songId, scope.bandId, variant]);

export function defaultArrangement(songId: string, variant: ArrangementVariant, roster: readonly RosterMember[]): ArrangementDraft {
  const plan = suggestDefaultSongPlan(songId, roster);
  return { variant, plan: variant === 'acoustic' ? { ...plan, parts: [] } : plan };
}

export function draftIssues(draft: ArrangementDraft, roster: readonly RosterMember[]): string[] {
  const mode = arrangementMode(draft.variant);
  return [
    ...(!draft.plan.parts.length ? ['empty_arrangement'] : []),
    ...validatePerformancePlan(draft.plan, mode).map(issue => issue.code),
    ...validateRosterSongPlan(draft.plan, roster, mode).map(issue => issue.code),
  ];
}

/** Draft roles only. Exact equipment is deliberately not accepted here. */
export function toggleDraftRole(draft: ArrangementDraft, roster: readonly RosterMember[], performerId: string, role: string): ArrangementDraft {
  const capability = roster.map(getPerformerCapabilities).find(c => c?.performerId === performerId);
  const option = capability?.options.find(o => o.role === role);
  if (!option) return draft;
  const id = JSON.stringify([performerId, option.kind, option.role]);
  const existing = draft.plan.parts.find(p => p.performerId === performerId && p.role === role && p.kind === option.kind);
  let parts: readonly PerformancePart[] = draft.plan.parts;
  if (existing) parts = parts.filter(p => p !== existing);
  else {
    if (draft.variant !== 'studio') parts = parts.filter(p => p.performerId !== performerId || p.kind !== option.kind);
    parts = [...parts, { id, performerId, role, kind: option.kind }];
  }
  return { ...draft, plan: { ...draft.plan, parts } };
}

/** Browser storage is untrusted. Reject malformed/foreign/equipment-bearing
 * drafts, never silently treat the data as an authoritative arrangement. */
export function parseStoredDraft(raw: string | null, scope: DraftScope, variant: ArrangementVariant): ArrangementDraft | null {
  if (!raw || raw.length > 100_000) return null;
  try {
    const value = JSON.parse(raw);
    if (value?.variant !== variant || value?.plan?.schemaVersion !== STAGECRAFT_SCHEMA_VERSION ||
      value?.plan?.songId !== scope.songId || !Array.isArray(value.plan.parts) || value.plan.parts.length > 100) return null;
    const parts: PerformancePart[] = [];
    for (const part of value.plan.parts) {
      if (!part || ![part.id, part.performerId, part.role].every(v => typeof v === 'string' && v.trim().length > 0 && v.length <= 500) ||
        !['instrument','vocal'].includes(part.kind) || part.equipment !== undefined) return null;
      parts.push({ id: part.id, performerId: part.performerId, role: part.role, kind: part.kind });
    }
    const draft: ArrangementDraft = { variant, plan: { schemaVersion: STAGECRAFT_SCHEMA_VERSION, songId: scope.songId, parts } };
    if (validatePerformancePlan(draft.plan, arrangementMode(variant)).length) return null;
    return draft;
  } catch { return null; }
}
