import {describe,it,expect} from 'vitest';
import {scheduleHandoverWindow,reconstructHandoverState,type HandoverWindow,type ResolvedEquipment,type HandoverTiming} from './handoverTimeline';
import {STAGECRAFT_SCHEMA_VERSION,type EquipmentRef,type PerformancePart,type SongPerformancePlan} from './performancePlan';
const guitar:EquipmentRef={source:'catalog_inventory',id:'g'};
const secondGuitar:EquipmentRef={source:'catalog_inventory',id:'g2'};
const bass:EquipmentRef={source:'catalog_inventory',id:'b'};
const keys:EquipmentRef={source:'catalog_inventory',id:'k'};
const gear:ResolvedEquipment[]=[{ref:guitar,handling:'portable'},{ref:bass,handling:'portable'},{ref:keys,handling:'stationary'},{ref:secondGuitar,handling:'portable'}];
const part=(id:string,role:string,equipment?:EquipmentRef):PerformancePart=>({id,performerId:id,role,kind:'instrument',equipment});
const plan=(songId:string,...parts:PerformancePart[]):SongPerformancePlan=>({schemaVersion:STAGECRAFT_SCHEMA_VERSION,songId,parts});
const before=plan('s1',part('p','Electric Guitar',guitar));
const after=plan('s2',part('p','Keyboards',keys));
const window:HandoverWindow={id:'w',fromOccurrenceId:'o1',toOccurrenceId:'o2',startMs:1000,endMs:46000};
const timing:HandoverTiming={collect:4000,deliver:5000,release_station:2000,move_to_station:6000,role_change:1000};
describe('instrument handover timeline',()=>{
 it('uses existing transition window and moves to a stationary instrument',()=>{
   const s=scheduleHandoverWindow(window,before,after,gear,timing);
   expect(s.status).toBe('scheduled');expect(s.requiredMs).toBe(10000);
   expect(s.cues.map(c=>[c.action,c.startMs,c.endMs])).toEqual([['collect',1000,5000],['move_to_station',5000,11000]]);
 });
 it('does not replace the same physical guitar unnecessarily',()=>{
   expect(scheduleHandoverWindow(window,before,plan('s2',part('p','Electric Guitar',guitar)),gear,timing).cues).toEqual([]);
   expect(scheduleHandoverWindow(window,before,plan('s2',part('p','Rhythm Guitar',guitar)),gear,timing).cues.map(c=>c.action)).toEqual(['role_change']);
 });
 it('exchanges different copies even if the role is the same',()=>{
   const s=scheduleHandoverWindow(window,before,plan('s2',part('p','Electric Guitar',secondGuitar)),gear,timing);
   expect(s.cues.map(c=>c.action)).toEqual(['collect','deliver']);
 });
 it('releases all gear before acquiring any exchanged gear',()=>{
   const a=plan('s1',part('p','Electric Guitar',guitar),part('q','Bass Guitar',bass));
   const b=plan('s2',part('p','Bass Guitar',bass),part('q','Electric Guitar',guitar));
   expect(scheduleHandoverWindow(window,a,b,gear,timing).cues.map(c=>c.action)).toEqual(['collect','collect','deliver','deliver']);
 });
 it('does not emit partial cues when the transition is too short',()=>{
   const s=scheduleHandoverWindow({...window,endMs:6000},before,after,gear,timing);
   expect(s).toMatchObject({status:'insufficient_window',requiredMs:10000,cues:[]});
 });
 it('requires resolved canonical equipment for all physical parts',()=>{
   expect(scheduleHandoverWindow(window,before,plan('s2',part('p','Keyboards')),gear,timing).status).toBe('unresolved_equipment');
   expect(scheduleHandoverWindow(window,before,after,[gear[0]],timing).status).toBe('unresolved_equipment');
   expect(scheduleHandoverWindow(window,before,after,[...gear,gear[0]],timing).status).toBe('invalid_plan');
 });
 it('reconstructs deterministic state during, after and before a handover',()=>{
   const s=scheduleHandoverWindow(window,before,after,gear,timing);
   expect(reconstructHandoverState(before,s,3000)).toMatchObject({instruments:[{equipment:guitar}],activeCue:{action:'collect'},progress:.5});
   expect(reconstructHandoverState(before,s,5000).instruments).toEqual([]);
   expect(reconstructHandoverState(before,s,11000).instruments[0].equipment).toEqual(keys);
   expect(reconstructHandoverState(before,s,0).instruments[0].equipment).toEqual(guitar);
   expect(reconstructHandoverState(before,s,3000)).toEqual(reconstructHandoverState(before,s,3000));
 });
 it('rejects invalid windows and unsafe durations',()=>{
   expect(scheduleHandoverWindow({...window,endMs:0},before,after,gear,timing).status).toBe('invalid_plan');
   expect(scheduleHandoverWindow(window,before,after,gear,{...timing,collect:NaN}).status).toBe('invalid_plan');
 });
});
