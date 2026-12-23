import {describe,it,expect} from 'vitest';
import {buildPersonalHandoverPreview} from './personalHandoverPreview';
import {buildEquipmentManifest,type ManifestRow} from './equipmentManifest';
import {suggestedOccurrence} from './setlistArrangementPlan';
import {toggleDraftRole} from './arrangementDraft';
import type {OwnedInstrument} from './ownedInstruments';
const roster=[{id:'m',profile_id:'p',instrument_role:'Electric Guitar',instrument_roles:['Electric Guitar','Keyboards'],vocal_role:'Lead Vocals'},{id:'n',profile_id:'q',instrument_role:'Bass Guitar'}];
const makeRow=(id:string,position:number):ManifestRow=>{
 const item={id,songId:id,title:id,section:'main' as const,position};
 return {item,choice:suggestedOccurrence(item,roster),issues:[]};
};
const a=makeRow('a',1),rawB=makeRow('b',2);
const b={...rawB,choice:{...rawB.choice!,draft:toggleDraftRole(rawB.choice!.draft,roster,'p','Keyboards')}};
const guitar:OwnedInstrument={ref:{source:'catalog_inventory',id:'g'},profileId:'p',catalogId:'guitar',instrumentId:'electric_guitar',name:'Guitar',condition:90,quality:80,equipped:true,appearance:null};
const piano:OwnedInstrument={...guitar,ref:{source:'catalog_inventory',id:'k'},catalogId:'keys',instrumentId:'classical_piano',name:'Keys'};
const preview=(rows:ManifestRow[],inventory:OwnedInstrument[]|undefined,windowMs=45000)=>{
 const manifest=buildEquipmentManifest(rows,'p',inventory,()=>undefined,false);
 return buildPersonalHandoverPreview(rows,manifest.requirements,'p',windowMs);
};
describe('personal handover preview',()=>{
 it('uses actual owned type and excludes other performers',()=>{
   const result=preview([b,a],[guitar,piano]);
   expect(result).toHaveLength(1);
   expect(result[0].schedule.cues.map(c=>[c.performerId,c.action])).toEqual([['p','collect'],['p','move_to_station']]);
 });
 it('does not manufacture missing equipment or exceed a window',()=>{
   expect(preview([a,b],[guitar])[0].schedule.status).toBe('unresolved_equipment');
   expect(preview([a,b],undefined)[0].schedule.status).toBe('unresolved_equipment');
   expect(preview([a,b],[guitar,piano],5000)[0].schedule.status).toBe('insufficient_window');
 });
 it('does not bridge invalid rows, non-song items or encore breaks',()=>{
   expect(preview([a,{...b,item:{...b.item,section:'encore'}}],[guitar,piano])).toEqual([]);
   expect(preview([a,{...b,issues:['invalid']}],[guitar,piano])).toEqual([]);
   const gap={item:{...a.item,id:'gap',songId:null,position:2},choice:null,issues:[]};
   expect(preview([a,gap,{...b,item:{...b.item,position:3}}],[guitar,piano])).toEqual([]);
 });
});
