import type { ArrangementDraft, ArrangementVariant, DraftScope } from './arrangementDraft';
import { defaultArrangement, draftIssues, parseStoredDraft } from './arrangementDraft';
import type { RosterMember } from './rosterCapabilities';

export type RecordingPlanSource = 'suggested' | 'device' | 'shared';
export type RecordingPlan = { source: RecordingPlanSource; revision: number | null; draft: ArrangementDraft };
export const recordingArrangementVariant = (version?: 'standard' | 'remix' | 'acoustic'): ArrangementVariant =>
  version === 'acoustic' ? 'acoustic' : 'studio';

/** Only import a saved song arrangement when the booking and ownership scope
 * agree. Band repertoire/cover ownership must be resolved on the server later. */
export function recordingArrangementScope(profileId: string, bookingBandId: string | null, song: {id:string;profile_id?:string|null;band_id?:string|null}): DraftScope | null {
  if (!profileId || !song.id) return null;
  if (bookingBandId) return song.band_id === bookingBandId ? {profileId,songId:song.id,bandId:bookingBandId} : null;
  return !song.band_id && song.profile_id === profileId ? {profileId,songId:song.id,bandId:null} : null;
}
export function suggestedRecordingPlan(songId:string,variant:ArrangementVariant,roster:readonly RosterMember[]):RecordingPlan {
  return {source:'suggested',revision:null,draft:defaultArrangement(songId,variant,roster)};
}
export function importRecordingPlan(scope:DraftScope,variant:ArrangementVariant,raw:string|null,source:'device'|'shared',revision:number|null):RecordingPlan|null {
  const draft=parseStoredDraft(raw,scope,variant);
  if(!draft||source==='shared'&&(!Number.isSafeInteger(revision)||Number(revision)<1))return null;
  return {source,revision:source==='shared'?revision:null,draft};
}
export function reviewRecordingPlan(plan:RecordingPlan,roster:readonly RosterMember[],excludedIds:readonly string[]=[]){
  const excluded=new Set(excludedIds);
  const omittedParts=plan.draft.plan.parts.filter(p=>excluded.has(p.performerId));
  const activeParts=plan.draft.plan.parts.filter(p=>!excluded.has(p.performerId));
  const issues=draftIssues(plan.draft,roster);
  return {
    issues:[...new Set([...issues,...(omittedParts.length?['selected_performer_unavailable']:[])])],
    performers:new Set(activeParts.map(p=>p.performerId)).size,
    instruments:[...new Set(activeParts.filter(p=>p.kind==='instrument').map(p=>p.role))],
    vocalParts:activeParts.filter(p=>p.kind==='vocal').length,
    omittedParts,
  };
}
