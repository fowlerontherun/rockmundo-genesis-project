import {describe,it,expect} from 'vitest';
import {buildRehearsalBrief} from './rehearsalBrief';
import {defaultArrangement,toggleDraftRole} from './arrangementDraft';
import {emptyPreferences,changePreference} from './songInstrumentPreferences';
import type {OwnedInstrument} from './ownedInstruments';
const roster=[{id:'m',profile_id:'p',instrument_role:'Electric Guitar',instrument_roles:['Electric Guitar','Keyboards'],vocal_role:'Lead Vocals'}];
const scope={profileId:'p',songId:'s',bandId:'b'};
const base={scope,variant:'live' as const,draft:defaultArrangement('s','live',roster),source:'suggested' as const,revision:null,roster,durationMinutes:120};
const guitar:OwnedInstrument={ref:{source:'catalog_inventory',id:'g'},profileId:'p',catalogId:'model',instrumentId:'electric_guitar',name:'Guitar',condition:90,quality:80,equipped:true,appearance:null};
describe('rehearsal preparation brief',()=>{
 it('identifies personal instrument and vocals and splits a single time budget',()=>{
   const brief=buildRehearsalBrief(base);
   expect(brief.parts.map(p=>p.role)).toEqual(['Electric Guitar','Lead Vocals']);
   expect(brief.parts.every(p=>p.own)).toBe(true);
   expect(brief.agenda.reduce((n,p)=>n+p.minutes,0)).toBe(120);
 });
 it('reflects song-specific role changes',()=>{
   const draft=toggleDraftRole(base.draft,roster,'p','Keyboards');
   expect(buildRehearsalBrief({...base,draft}).parts.map(p=>p.role)).toEqual(['Lead Vocals','Keyboards']);
 });
 it('warns about stale roster parts rather than counting readiness',()=>{
   expect(buildRehearsalBrief({...base,roster:[]}).issues).toContain('performer_not_in_roster');
   expect(buildRehearsalBrief({...base,roster:[]}).parts.every(p=>!p.available)).toBe(true);
 });
 it('previews own VIP gear without requiring other musicians inventory',()=>{
   const preferences=changePreference(emptyPreferences(),'p','Electric Guitar',guitar.ref,['Electric Guitar'],[guitar],true);
   const brief=buildRehearsalBrief({...base,preferences,inventory:[guitar],vip:true});
   expect(brief.parts[0].gear?.status).toBe('preferred');
   expect(brief.parts[1].gear).toBeNull();
   expect(buildRehearsalBrief({...base,preferences,inventory:[],vip:true}).parts[0].gear?.preferenceUnavailable).toBe(true);
 });
 it('rejects wrong song, variant and invalid shared revision',()=>{
   expect(()=>buildRehearsalBrief({...base,scope:{...scope,songId:'other'}})).toThrow();
   expect(()=>buildRehearsalBrief({...base,variant:'studio'})).toThrow();
   expect(()=>buildRehearsalBrief({...base,source:'shared',revision:0})).toThrow();
 });
 it('bounds invalid duration and retains valid shared provenance',()=>{
   expect(buildRehearsalBrief({...base,durationMinutes:NaN}).agenda.every(p=>p.minutes===0)).toBe(true);
   expect(buildRehearsalBrief({...base,source:'shared',revision:4}).revision).toBe(4);
 });
});
