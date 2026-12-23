import { planInstrumentTransitions, validatePerformancePlan, type EquipmentRef, type PerformancePart, type SongPerformancePlan } from './performancePlan';

export const HANDOVER_SCHEMA_VERSION=1 as const;
export type Handling='portable'|'stationary';
export type ResolvedEquipment=Readonly<{ref:EquipmentRef;handling:Handling}>;
export type HandoverAction='collect'|'deliver'|'release_station'|'move_to_station'|'role_change';
export type HandoverWindow=Readonly<{id:string;fromOccurrenceId:string;toOccurrenceId:string;startMs:number;endMs:number}>;
export type HandoverTiming=Readonly<Record<HandoverAction,number>>;
export type HandoverCue=Readonly<{id:string;performerId:string;action:HandoverAction;startMs:number;endMs:number;equipment:EquipmentRef;role:string}>;
export type HandoverSchedule=Readonly<{schemaVersion:1;window:HandoverWindow;status:'scheduled'|'unresolved_equipment'|'invalid_plan'|'insufficient_window';requiredMs:number|null;cues:readonly HandoverCue[]}>;
const key=(ref:EquipmentRef)=>JSON.stringify([ref.source,ref.id]);
const physicalSources=new Set(['personal_gear','player_instrument','catalog_inventory','luthiery','provided']);
const validRef=(ref:EquipmentRef)=>physicalSources.has(ref.source)&&!!ref.id.trim();
const validTime=(value:number)=>Number.isSafeInteger(value)&&value>=0;
const actions:HandoverAction[]=['collect','deliver','release_station','move_to_station','role_change'];

/** Deterministic serial cue scheduler. Inputs must already represent canonical,
 * authorized equipment, actual performers and a committed transition window.
 * This function is not an inventory, attendance, or crew authority. It never
 * extends a window, guesses an item, or emits a partial handover. */
export function scheduleHandoverWindow(window:HandoverWindow,previous:SongPerformancePlan,next:SongPerformancePlan,equipment:readonly ResolvedEquipment[],timing:HandoverTiming):HandoverSchedule{
 const result=(status:HandoverSchedule['status'],requiredMs:number|null=null,cues:readonly HandoverCue[]=[]):HandoverSchedule=>({schemaVersion:1,window:{...window},status,requiredMs,cues});
 if(!window.id.trim()||!window.fromOccurrenceId.trim()||!window.toOccurrenceId.trim()||window.fromOccurrenceId===window.toOccurrenceId||!validTime(window.startMs)||!validTime(window.endMs)||window.endMs<window.startMs||
    actions.some(a=>!validTime(timing[a])||timing[a]===0))return result('invalid_plan');
 // Empty part lists may represent a performer entering or leaving a scoped preview.
 if(validatePerformancePlan(previous,'live').length||validatePerformancePlan(next,'live').length)return result('invalid_plan');
 const gear=new Map<string,ResolvedEquipment>();
 for(const entry of equipment){
   if(!validRef(entry.ref)||!['portable','stationary'].includes(entry.handling)||gear.has(key(entry.ref)))return result('invalid_plan');
   gear.set(key(entry.ref),entry);
 }
 const parts=[...previous.parts,...next.parts].filter(p=>p.kind==='instrument');
 if(parts.some(p=>!p.equipment||!validRef(p.equipment)||!gear.has(key(p.equipment))))return result('unresolved_equipment');
 const release:Array<{part:PerformancePart;action:HandoverAction}>=[];
 const acquire:Array<{part:PerformancePart;action:HandoverAction}>=[];
 const reassign:Array<{part:PerformancePart;action:HandoverAction}>=[];
 for(const transition of planInstrumentTransitions(previous,next)){
   if(transition.kind==='resolve_equipment')return result('unresolved_equipment');
   if(transition.kind==='role_change'&&transition.to){reassign.push({part:transition.to,action:'role_change'});continue;}
   if(transition.from?.equipment)release.push({part:transition.from,action:gear.get(key(transition.from.equipment))!.handling==='stationary'?'release_station':'collect'});
   if(transition.to?.equipment)acquire.push({part:transition.to,action:gear.get(key(transition.to.equipment))!.handling==='stationary'?'move_to_station':'deliver'});
 }
 // Release all instruments before acquiring any: no double occupancy during
 // authorized exchanges, including two performers changing stations.
 const sequence=[...release,...acquire,...reassign];
 const requiredMs=sequence.reduce((sum,cue)=>sum+timing[cue.action],0);
 if(!Number.isSafeInteger(requiredMs))return result('invalid_plan');
 if(requiredMs>window.endMs-window.startMs)return result('insufficient_window',requiredMs);
 let cursor=window.startMs;
 const cues=sequence.map(({part,action},index):HandoverCue=>{
   const startMs=cursor;cursor+=timing[action];
   return {id:JSON.stringify([window.id,index]),performerId:part.performerId,action,startMs,endMs:cursor,equipment:{...part.equipment!},role:part.role};
 });
 return result('scheduled',requiredMs,cues);
}

export type StageInstrumentState=Readonly<{performerId:string;role:string;equipment:EquipmentRef}>;
/** Pure replay reconstruction from a window's immutable starting plan. A cue
 * changes stage occupancy only when it ends. Seeking backwards recomputes
 * from the same plan; no timers, random numbers, or mutation of replay data. */
export function reconstructHandoverState(previous:SongPerformancePlan,schedule:HandoverSchedule,positionMs:number){
 const state=new Map<string,StageInstrumentState>();
 for(const p of previous.parts)if(p.kind==='instrument'&&p.equipment)state.set(p.performerId,{performerId:p.performerId,role:p.role,equipment:{...p.equipment}});
 const at=Number.isFinite(positionMs)?positionMs:schedule.window.startMs;
 let activeCue:HandoverCue|null=null;
 if(schedule.status==='scheduled')for(const cue of schedule.cues){
   if(at>=cue.endMs){
     if(cue.action==='collect'||cue.action==='release_station')state.delete(cue.performerId);
     else state.set(cue.performerId,{performerId:cue.performerId,role:cue.role,equipment:{...cue.equipment}});
   }else if(at>=cue.startMs){activeCue=cue;break;}
   else break;
 }
 return {instruments:[...state.values()].sort((a,b)=>a.performerId<b.performerId?-1:a.performerId>b.performerId?1:0),activeCue,progress:activeCue?Math.max(0,Math.min(1,(at-activeCue.startMs)/(activeCue.endMs-activeCue.startMs))):0};
}
