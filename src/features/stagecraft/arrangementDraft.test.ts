import { describe,it,expect } from 'vitest';
import { defaultArrangement, toggleDraftRole, draftIssues, draftStorageKey, parseStoredDraft } from './arrangementDraft';
import type { RosterMember } from './rosterCapabilities';
const roster: RosterMember[] = [{id:'m',profile_id:'p',instrument_role:'Electric Guitar',instrument_roles:['Electric Guitar','Keyboards','Acoustic Guitar'],vocal_role:'Lead Vocals',member_status:'active'}];
const scope={profileId:'p',songId:'s',bandId:'b'};
describe('Stagecraft arrangement drafts',()=>{
  it('defaults to existing guitar and vocals',()=>{
    expect(defaultArrangement('s','live',roster).plan.parts.map(p=>p.role)).toEqual(['Electric Guitar','Lead Vocals']);
  });
  it('switches guitar to keys without removing vocals live',()=>{
    const next=toggleDraftRole(defaultArrangement('s','live',roster),roster,'p','Keyboards');
    expect(next.plan.parts.map(p=>p.role)).toEqual(['Lead Vocals','Keyboards']);
    expect(draftIssues(next,roster)).toEqual([]);
  });
  it('allows additional studio overdubs',()=>{
    const next=toggleDraftRole(defaultArrangement('s','studio',roster),roster,'p','Keyboards');
    expect(next.plan.parts).toHaveLength(3);
    expect(draftIssues(next,roster)).toEqual([]);
  });
  it('keeps acoustic separate without inventing parts',()=>{
    expect(defaultArrangement('s','acoustic',roster).plan.parts).toEqual([]);
    expect(draftIssues(defaultArrangement('s','acoustic',roster),roster)).toContain('empty_arrangement');
  });
  it('toggles a selected role off and refuses unavailable roles',()=>{
    const draft=defaultArrangement('s','live',roster);
    expect(toggleDraftRole(draft,roster,'p','Drums')).toBe(draft);
    expect(toggleDraftRole(draft,roster,'p','Electric Guitar').plan.parts.map(p=>p.role)).toEqual(['Lead Vocals']);
  });
  it('isolates profile, band, song and variant in storage keys',()=>{
    expect(new Set([draftStorageKey(scope,'live'),draftStorageKey({...scope,profileId:'q'},'live'),draftStorageKey({...scope,bandId:null},'live'),draftStorageKey({...scope,songId:'t'},'live'),draftStorageKey(scope,'studio')]).size).toBe(5);
  });
  it('round trips a valid draft and rejects cross-song/variant or malformed values',()=>{
    const draft=defaultArrangement('s','live',roster);
    const raw=JSON.stringify(draft);
    expect(parseStoredDraft(raw,scope,'live')).toEqual(draft);
    expect(parseStoredDraft(raw,{...scope,songId:'other'},'live')).toBeNull();
    expect(parseStoredDraft(raw,scope,'studio')).toBeNull();
    expect(parseStoredDraft('{',scope,'live')).toBeNull();
  });
  it('rejects forged equipment selections and duplicate parts',()=>{
    const draft=defaultArrangement('s','live',roster);
    const part=draft.plan.parts[0];
    for(const parts of [[{...part,equipment:{source:'catalog_inventory',id:'x'}}],[part,part]]) expect(parseStoredDraft(JSON.stringify({...draft,plan:{...draft.plan,parts}}),scope,'live')).toBeNull();
  });
  it('flags old draft roles if the roster has changed',()=>{
    expect(draftIssues(defaultArrangement('s','live',roster),[])).toContain('performer_not_in_roster');
  });
});
