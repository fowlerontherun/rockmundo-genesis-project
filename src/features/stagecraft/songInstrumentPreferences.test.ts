import {describe,it,expect} from 'vitest';
import {activeVipSubscription,changePreference,emptyPreferences,parsePreferences,preferenceForRole,preferenceStorageKey,previewPreference} from './songInstrumentPreferences';
import type {OwnedInstrument} from './ownedInstruments';
const item=(id:string,overrides:Partial<OwnedInstrument>={}):OwnedInstrument=>({ref:{source:'catalog_inventory',id},profileId:'p',catalogId:'model',instrumentId:'electric_guitar',name:'Guitar',condition:90,quality:80,equipped:false,appearance:null,...overrides});
const a=item('a',{equipped:true}),b=item('b');
const roles=['Electric Guitar','Lead Vocals'];
const pick=()=>changePreference(emptyPreferences(),'p','Electric Guitar',b.ref,roles,[a,b],true);
describe('personal song equipment preferences',()=>{
  it('separates character/song/band/variant storage scopes',()=>{
    const s={profileId:'p',songId:'s',bandId:'b'};
    expect(new Set([preferenceStorageKey(s,'live'),preferenceStorageKey(s,'studio'),preferenceStorageKey({...s,profileId:'q'},'live'),preferenceStorageKey({...s,songId:'t'},'live'),preferenceStorageKey({...s,bandId:null},'live')]).size).toBe(5);
  });
  it('selects a particular copy of an owned instrument',()=>{
    expect(preferenceForRole(pick(),'electric_guitar')).toEqual(b.ref);
    expect(previewPreference(pick(),'p','Electric Guitar',[a,b],true).item?.ref).toEqual(b.ref);
  });
  it('refuses foreign, broken, unknown condition and incompatible gear',()=>{
    for(const gear of [item('b',{profileId:'q'}),item('b',{condition:0}),item('b',{condition:null}),item('b',{instrumentId:'bass_guitar'})])
      expect(()=>changePreference(emptyPreferences(),'p','Electric Guitar',gear.ref,roles,[gear],true)).toThrow('instrument_unavailable');
  });
  it('requires VIP and declared instrumental roles',()=>{
    expect(()=>changePreference(emptyPreferences(),'p','Electric Guitar',b.ref,roles,[b],false)).toThrow('vip_required');
    expect(()=>changePreference(emptyPreferences(),'p','Lead Vocals',b.ref,roles,[b],true)).toThrow('role_unavailable');
    expect(()=>changePreference(emptyPreferences(),'p','Bass Guitar',b.ref,roles,[b],true)).toThrow('role_unavailable');
  });
  it('keeps a missing preference visible and falls back without silently replacing it',()=>{
    const prefs=pick();
    expect(previewPreference(prefs,'p','Electric Guitar',[a],true)).toMatchObject({status:'equipped_default',preferenceUnavailable:true});
    expect(preferenceForRole(prefs,'Electric Guitar')).toEqual(b.ref);
    expect(previewPreference(prefs,'p','Electric Guitar',[],true).status).toBe('provided_required');
  });
  it('ignores saved VIP preference after expiry without deleting it',()=>{
    expect(previewPreference(pick(),'p','Electric Guitar',[a,b],false).item?.ref).toEqual(a.ref);
  });
  it('checks both entitlement dates and active status',()=>{
    const sub={status:'active',starts_at:'2026-12-01',expires_at:'2027-01-01'};
    expect(activeVipSubscription(sub,Date.parse('2026-12-23'))).toBe(true);
    expect(activeVipSubscription(sub,Date.parse('2027-01-01'))).toBe(false);
    expect(activeVipSubscription(sub,Date.parse('2026-11-30'))).toBe(false);
    expect(activeVipSubscription({...sub,status:'cancelled'},Date.parse('2026-12-23'))).toBe(false);
  });
  it('round trips safe refs, clears choices, rejects malformed and forged sources',()=>{
    expect(parsePreferences(JSON.stringify(pick()))).toEqual(pick());
    expect(changePreference(pick(),'p','Electric Guitar',null,roles,[b],true)).toEqual(emptyPreferences());
    expect(parsePreferences(JSON.stringify({version:1,preferences:[{role:'Electric Guitar',equipment:{source:'provided',id:'a'}}]}))).toEqual(emptyPreferences());
    expect(parsePreferences('{')).toEqual(emptyPreferences());
  });
});
