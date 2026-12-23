import { defaultArrangement, draftIssues, parseStoredDraft, type ArrangementDraft, type DraftScope } from './arrangementDraft';
import { resolveRosterRole, type RosterMember } from './rosterCapabilities';
import type { PerformancePart } from './performancePlan';

export type LiveVariant = 'live' | 'acoustic';
export type SetlistOccurrence = { id:string; songId:string|null; title:string; section:'main'|'encore'; position:number; version?:string|null };
export type SetlistScope = {profileId:string;bandId:string;setlistId:string};
export type OccurrenceDraft = {draft:ArrangementDraft;source:'suggested'|'device'|'shared'|'custom';revision:number|null};
export const occurrenceStorageKey=(scope:SetlistScope,item:SetlistOccurrence)=>
  'rockmundo:stagecraft:setlist-occurrence:v1:'+JSON.stringify([scope.profileId,scope.bandId,scope.setlistId,item.id,item.songId]);
export const songScope=(scope:SetlistScope,item:SetlistOccurrence):DraftScope=>({profileId:scope.profileId,bandId:scope.bandId,songId:item.songId??''});
export function orderedOccurrences(items:readonly SetlistOccurrence[]){
  return [...items].sort((a,b)=>Number(a.section==='encore')-Number(b.section==='encore')||a.position-b.position||a.id.localeCompare(b.id));
}
export function suggestedOccurrence(item:SetlistOccurrence,roster:readonly RosterMember[],variant:LiveVariant=item.version==='acoustic'?'acoustic':'live'):OccurrenceDraft{
  return {source:'suggested',revision:null,draft:defaultArrangement(item.songId??'',variant,roster)};
}
export function readOccurrence(raw:string|null,scope:SetlistScope,item:SetlistOccurrence):OccurrenceDraft|null{
  if(!raw||raw.length>110000||!item.songId)return null;
  try{
    const v=JSON.parse(raw);
    if(v?.occurrenceId!==item.id||v?.setlistId!==scope.setlistId||v?.bandId!==scope.bandId||v?.profileId!==scope.profileId||
      !['live','acoustic'].includes(v?.draft?.variant)||!['custom','device','shared','suggested'].includes(v?.source))return null;
    if(v.source==='shared'&&(!Number.isSafeInteger(v.revision)||v.revision<1))return null;
    if(v.source!=='shared'&&v.revision!==null)return null;
    const draft=parseStoredDraft(JSON.stringify(v.draft),songScope(scope,item),v.draft.variant);
    return draft?{draft,source:v.source,revision:v.revision}:null;
  }catch{return null;}
}
export function encodeOccurrence(scope:SetlistScope,item:SetlistOccurrence,value:OccurrenceDraft,roster:readonly RosterMember[]){
  const raw=JSON.stringify({...scope,occurrenceId:item.id,...value});
  if(!readOccurrence(raw,scope,item)||draftIssues(value.draft,roster).length)throw Error('invalid_setlist_arrangement');
  return raw;
}
export type RoleTransition={performerId:string;from:string|null;to:string|null;kind:'instrument_type_change'|'instrument_start'|'instrument_stop'|'equipment_unresolved'|'vocal_change'};
function roleMap(parts:readonly PerformancePart[],kind:PerformancePart['kind']){return new Map(parts.filter(p=>p.kind===kind).map(p=>[p.performerId,p.role]));}
/** Planning-level role comparison only. No physical equipment identity, timing,
 * attendance, roadie reservation or actual handover is inferred. */
export function compareOccurrenceRoles(previous:ArrangementDraft,next:ArrangementDraft):RoleTransition[]{
  const result:RoleTransition[]=[];
  for(const kind of ['instrument','vocal'] as const){
    const before=roleMap(previous.plan.parts,kind),after=roleMap(next.plan.parts,kind);
    for(const performerId of [...new Set([...before.keys(),...after.keys()])].sort()){
      const from=before.get(performerId)??null,to=after.get(performerId)??null;
      if(kind==='vocal'){if(from!==to)result.push({performerId,from,to,kind:'vocal_change'});continue;}
      if(from===null)result.push({performerId,from,to,kind:'instrument_start'});
      else if(to===null)result.push({performerId,from,to,kind:'instrument_stop'});
      else {
        const a=resolveRosterRole(from),b=resolveRosterRole(to);
        result.push({performerId,from,to,kind:a&&b&&a.instrumentId!==b.instrumentId?'instrument_type_change':'equipment_unresolved'});
      }
    }
  }
  return result;
}
export function buildSetlistOverview(items:readonly SetlistOccurrence[],roster:readonly RosterMember[],choices:Readonly<Record<string,OccurrenceDraft|undefined>>){
  let previous:ArrangementDraft|null=null;
  let previousSection:SetlistOccurrence['section']|null=null;
  return orderedOccurrences(items).map(item=>{
    if(!item.songId){previous=null;previousSection=null;return {item,choice:null,issues:[],transitions:[] as RoleTransition[]};}
    const choice=choices[item.id]??suggestedOccurrence(item,roster);
    const issues=[...draftIssues(choice.draft,roster),...(choice.draft.plan.songId!==item.songId||choice.draft.variant==='studio'?['invalid_occurrence_scope']:[])];
    const transitions=previous&&previousSection===item.section&&!issues.length?compareOccurrenceRoles(previous,choice.draft):[];
    previous=issues.length?null:choice.draft;previousSection=item.section;
    return {item,choice,issues,transitions};
  });
}
