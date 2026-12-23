import {draftIssues,type ArrangementDraft,type DraftScope,type ArrangementVariant} from './arrangementDraft';
import {getPerformerCapabilities,type RosterMember} from './rosterCapabilities';
import {previewPreference,type SongInstrumentPreferences} from './songInstrumentPreferences';
import type {OwnedInstrument} from './ownedInstruments';

export type RehearsalBriefSource='suggested'|'device'|'shared';
export type RehearsalBriefInput={scope:DraftScope;variant:ArrangementVariant;draft:ArrangementDraft;source:RehearsalBriefSource;revision:number|null;roster:readonly RosterMember[];durationMinutes:number;preferences?:SongInstrumentPreferences;inventory?:readonly OwnedInstrument[];vip?:boolean};
export function buildRehearsalBrief(input:RehearsalBriefInput){
  if(input.draft.plan.songId!==input.scope.songId||input.draft.variant!==input.variant)throw Error('rehearsal_arrangement_scope_mismatch');
  if(input.source==='shared'&&(!Number.isSafeInteger(input.revision)||Number(input.revision)<1))throw Error('invalid_shared_revision');
  const issues=draftIssues(input.draft,input.roster);
  const capabilities=new Map(input.roster.flatMap(member=>{const c=getPerformerCapabilities(member);return c?[[c.performerId,c] as const]:[];}));
  const parts=input.draft.plan.parts.map(part=>{
    const available=capabilities.get(part.performerId)?.options.some(o=>o.role===part.role&&o.kind===part.kind)??false;
    const own=part.performerId===input.scope.profileId;
    const gear=own&&part.kind==='instrument'&&input.preferences&&input.inventory?previewPreference(input.preferences,input.scope.profileId,part.role,input.inventory,input.vip===true):null;
    return {id:part.id,performerId:part.performerId,role:part.role,kind:part.kind,available,own,gear};
  });
  // Suggested agenda only; time allocation never grants XP or familiarity.
  const minutes=Number.isFinite(input.durationMinutes)?Math.max(0,Math.min(480,Math.floor(input.durationMinutes))):0;
  const warmup=Math.floor(minutes*.15);
  const focused=Math.floor(minutes*.35);
  return {parts,issues:[...new Set(issues)],musicians:new Set(parts.map(p=>p.performerId)).size,
    agenda:[{label:'Warm-up and sound balance',minutes:warmup},{label:'Individual parts and transitions',minutes:focused},{label:'Full arrangement run-throughs',minutes:minutes-warmup-focused}],
    source:input.source,revision:input.source==='shared'?input.revision:null};
}
