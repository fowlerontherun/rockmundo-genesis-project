import {describe,it,expect} from 'vitest';
import {buildSetlistOverview,compareOccurrenceRoles,encodeOccurrence,readOccurrence,occurrenceStorageKey,suggestedOccurrence,type SetlistOccurrence} from './setlistArrangementPlan';
import {toggleDraftRole} from './arrangementDraft';
const scope={profileId:'p',bandId:'b',setlistId:'set'};
const roster=[{id:'m',profile_id:'p',instrument_role:'Electric Guitar',instrument_roles:['Electric Guitar','Keyboards'],vocal_role:'Lead Vocals'}];
const item=(id:string,position:number,extra:Partial<SetlistOccurrence>={}):SetlistOccurrence=>({id,songId:'song',title:id,section:'main',position,...extra});
const a=item('a',1),b=item('b',2);
const first=suggestedOccurrence(a,roster);
const second={...suggestedOccurrence(b,roster),source:'custom' as const,draft:toggleDraftRole(first.draft,roster,'p','Keyboards')};
describe('stagecraft setlist occurrence plans',()=>{
 it('keys repeats by occurrence, not song ID, and survives reordering',()=>{
  expect(occurrenceStorageKey(scope,a)).not.toBe(occurrenceStorageKey(scope,b));
  expect(occurrenceStorageKey(scope,a)).toBe(occurrenceStorageKey(scope,{...a,position:3}));
  const raw=encodeOccurrence(scope,b,second,roster);
  expect(readOccurrence(raw,scope,b)).toEqual(second);
  expect(readOccurrence(raw,scope,a)).toBeNull();
  expect(readOccurrence(raw,{...scope,profileId:'q'},b)).toBeNull();
  expect(readOccurrence(raw,scope,{...b,songId:'other'})).toBeNull();
 });
 it('detects type changes without claiming physical handovers',()=>{
  expect(compareOccurrenceRoles(first.draft,second.draft)).toEqual([{performerId:'p',from:'Electric Guitar',to:'Keyboards',kind:'instrument_type_change'}]);
  expect(compareOccurrenceRoles(first.draft,first.draft)[0].kind).toBe('equipment_unresolved');
 });
 it('orders main before encore and does not infer transitions across encore breaks',()=>{
  const rows=buildSetlistOverview([{...b,section:'encore',position:1},a],roster,{b:second});
  expect(rows.map(r=>r.item.id)).toEqual(['a','b']);
  expect(rows[1].transitions).toEqual([]);
 });
 it('breaks comparisons at performance items and invalid plans',()=>{
  const gap=item('gap',2,{songId:null});
  expect(buildSetlistOverview([a,gap,{...b,position:3}],roster,{b:second})[2].transitions).toEqual([]);
  expect(buildSetlistOverview([a,b],[],{a:first,b:second})[1].issues).toContain('performer_not_in_roster');
 });
 it('rejects invalid shared revisions and studio overdub data',()=>{
  expect(()=>encodeOccurrence(scope,b,{...second,source:'shared',revision:0},roster)).toThrow();
  expect(()=>encodeOccurrence(scope,b,{...second,draft:{...second.draft,variant:'studio'}},roster)).toThrow();
 });
 it('supports acoustic-specific choices and requires intentional parts',()=>{
  const acoustic=suggestedOccurrence({...a,version:'acoustic'},roster);
  expect(acoustic.draft.variant).toBe('acoustic');
  expect(()=>encodeOccurrence(scope,a,acoustic,roster)).toThrow();
 });
});
