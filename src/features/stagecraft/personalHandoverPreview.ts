import {STAGE_INSTRUMENTS} from '../gig-demo-3d/instrumentCatalog';
import {orderedOccurrences} from './setlistArrangementPlan';
import type {ManifestRow,ManifestRequirement} from './equipmentManifest';
import {scheduleHandoverWindow,type HandoverTiming,type ResolvedEquipment} from './handoverTimeline';
import type {SongPerformancePlan} from './performancePlan';

export const PREVIEW_HANDOVER_TIMING:HandoverTiming={collect:4000,deliver:5000,release_station:2000,move_to_station:6000,role_change:1000};

/** Personal packing preview only: exact refs belong to the current character's
 * projected inventory. An estimate does not establish physical presence or
 * crew capacity; no cue is sent to the gig engine. */
export function buildPersonalHandoverPreview(rows:readonly ManifestRow[],requirements:readonly ManifestRequirement[],profileId:string,transitionMs:number){
 const byId=new Map(rows.map(r=>[r.item.id,r]));
 const sorted=orderedOccurrences(rows.map(r=>r.item));
 const requirementMap=new Map(requirements.filter(r=>r.performerId===profileId).map(r=>[JSON.stringify([r.occurrenceId,r.role]),r]));
 const plans=new Map<string,SongPerformancePlan>();
 const equipment=new Map<string,ResolvedEquipment>();
 for(const row of rows){
   if(!row.item.songId||!row.choice||row.issues.length||row.choice.draft.variant==='studio'||row.choice.draft.plan.songId!==row.item.songId||!row.choice.draft.plan.parts.length)continue;
   const plan=row.choice.draft.plan;
   const parts=plan.parts.filter(p=>p.performerId===profileId).map(p=>{
     const gear=requirementMap.get(JSON.stringify([row.item.id,p.role]))?.item;
     if(p.kind!=='instrument'||!gear||gear.profileId!==profileId)return {...p,equipment:undefined};
     equipment.set(JSON.stringify([gear.ref.source,gear.ref.id]),{ref:gear.ref,handling:STAGE_INSTRUMENTS[gear.instrumentId].stationary?'stationary':'portable'});
     return {...p,equipment:gear.ref};
   });
   plans.set(row.item.id,{...plan,parts});
 }
 return sorted.slice(1).flatMap((next,index)=>{
   const previous=sorted[index];
   const before=plans.get(previous.id),after=plans.get(next.id);
   if(!byId.has(previous.id)||!byId.has(next.id)||!before||!after||previous.section!==next.section)return [];
   if(![...before.parts,...after.parts].some(p=>p.kind==='instrument'))return [];
   return [{from:previous,to:next,schedule:scheduleHandoverWindow({id:JSON.stringify([previous.id,next.id]),fromOccurrenceId:previous.id,toOccurrenceId:next.id,startMs:0,endMs:transitionMs},before,after,[...equipment.values()],PREVIEW_HANDOVER_TIMING)}];
 });
}
