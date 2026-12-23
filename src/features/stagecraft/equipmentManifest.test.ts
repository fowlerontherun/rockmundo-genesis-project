import {describe,it,expect} from 'vitest';
import {buildEquipmentManifest,type ManifestRow} from './equipmentManifest';
import {suggestedOccurrence} from './setlistArrangementPlan';
import {changePreference,emptyPreferences} from './songInstrumentPreferences';
import type {OwnedInstrument} from './ownedInstruments';
const roster=[{id:'m',profile_id:'p',instrument_role:'Electric Guitar',vocal_role:'Lead Vocals'},{id:'n',profile_id:'q',instrument_role:'Bass Guitar'}];
const item=(id:string,songId:string)=>({id,songId,title:id,section:'main' as const,position:1});
const row=(id:string,songId:string):ManifestRow=>{const i=item(id,songId);return {item:i,choice:suggestedOccurrence(i,roster),issues:[]};};
const gear=(id:string,condition=90):OwnedInstrument=>({ref:{source:'catalog_inventory',id},profileId:'p',catalogId:'model',instrumentId:'electric_guitar',name:'Guitar '+id,condition,quality:80,equipped:id==='a',appearance:null});
const a=gear('a'),b=gear('b');
const prefs=changePreference(emptyPreferences(),'p','Electric Guitar',b.ref,['Electric Guitar'],[a,b],true);
describe('setlist equipment manifest preview',()=>{
 it('deduplicates repeated use of the same physical instrument',()=>{
  const m=buildEquipmentManifest([row('1','s'),row('2','t')],'p',[a,b],()=>undefined,false);
  expect(m.packing).toHaveLength(1);
  expect(m.packing[0].occurrenceIds).toEqual(['1','2']);
  expect(m.requirements).toHaveLength(4);
 });
 it('keeps same-model copies separate when VIP choices differ',()=>{
  const m=buildEquipmentManifest([row('1','s'),row('2','t')],'p',[a,b],id=>id==='t'?prefs:undefined,true);
  expect(m.packing.map(x=>x.item.ref.id)).toEqual(['a','b']);
 });
 it('retains unavailable preference warning and previews fallback',()=>{
  const m=buildEquipmentManifest([row('1','s')],'p',[a,gear('b',0)],()=>prefs,true);
  expect(m.requirements[0]).toMatchObject({status:'owned_preview',preferenceUnavailable:true,item:{ref:a.ref}});
 });
 it('does not infer ownership or transport for other musicians',()=>{
  const m=buildEquipmentManifest([row('1','s'),row('2','t')],'p',[a],()=>undefined,false);
  expect(m.otherRoleRequirements).toEqual([{performerId:'q',role:'Bass Guitar',occurrences:2}]);
  expect(m.requirements.filter(x=>x.performerId==='q').every(x=>x.status==='other_musician'&&x.item===null)).toBe(true);
 });
 it('distinguishes unknown inventory from verified no eligible equipment',()=>{
  expect(buildEquipmentManifest([row('1','s')],'p',undefined,()=>undefined,true).requirements[0].status).toBe('inventory_unverified');
  expect(buildEquipmentManifest([row('1','s')],'p',[],()=>undefined,true).requirements[0].status).toBe('provided_required');
 });
 it('skips invalid arrangements and rejects duplicate occurrence identity',()=>{
  expect(buildEquipmentManifest([{...row('1','s'),issues:['invalid']}],'p',[a],()=>undefined,true).skippedOccurrences).toEqual(['1']);
  expect(()=>buildEquipmentManifest([row('1','s'),row('1','t')],'p',[a],()=>undefined,true)).toThrow();
 });
 it('does not activate saved premium choices after expiry',()=>{
  expect(buildEquipmentManifest([row('1','s')],'p',[a,b],()=>prefs,false).packing[0].item.ref).toEqual(a.ref);
 });
});
