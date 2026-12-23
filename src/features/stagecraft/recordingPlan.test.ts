import {describe,it,expect} from 'vitest';
import {recordingArrangementScope,recordingArrangementVariant,suggestedRecordingPlan,importRecordingPlan,reviewRecordingPlan} from './recordingPlan';
import {toggleDraftRole} from './arrangementDraft';
const roster=[{id:'m',profile_id:'p',instrument_role:'Electric Guitar',instrument_roles:['Electric Guitar','Keyboards'],vocal_role:'Lead Vocals'}];
const scope={profileId:'p',songId:'s',bandId:'b'};
describe('recording arrangement preparation',()=>{
  it('uses studio by default and acoustic for an acoustic recording',()=>{
    expect(recordingArrangementVariant()).toBe('studio');
    expect(recordingArrangementVariant('remix')).toBe('studio');
    expect(recordingArrangementVariant('acoustic')).toBe('acoustic');
  });
  it('refuses importing another band or personal song into the wrong scope',()=>{
    expect(recordingArrangementScope('p','b',{id:'s',band_id:'b'})).toEqual(scope);
    expect(recordingArrangementScope('p','b',{id:'s',band_id:'other'})).toBeNull();
    expect(recordingArrangementScope('p','b',{id:'s',profile_id:'p'})).toBeNull();
    expect(recordingArrangementScope('p',null,{id:'s',profile_id:'other'})).toBeNull();
  });
  it('supports multiple studio instruments and independent vocals',()=>{
    const plan=suggestedRecordingPlan('s','studio',roster);
    const draft=toggleDraftRole(plan.draft,roster,'p','Keyboards');
    expect(reviewRecordingPlan({...plan,draft},roster)).toMatchObject({issues:[],performers:1,instruments:['Electric Guitar','Keyboards'],vocalParts:1});
  });
  it('keeps shared revision provenance and rejects invalid revisions',()=>{
    const raw=JSON.stringify(suggestedRecordingPlan('s','studio',roster).draft);
    expect(importRecordingPlan(scope,'studio',raw,'shared',3)).toMatchObject({source:'shared',revision:3});
    expect(importRecordingPlan(scope,'studio',raw,'shared',0)).toBeNull();
    expect(importRecordingPlan(scope,'acoustic',raw,'device',null)).toBeNull();
  });
  it('reports unavailable musicians rather than crediting them',()=>{
    const plan=suggestedRecordingPlan('s','studio',roster);
    expect(reviewRecordingPlan(plan,roster,['p'])).toMatchObject({issues:['selected_performer_unavailable'],performers:0,instruments:[],vocalParts:0});
  });
  it('reports stale role assignments',()=>{
    const plan=suggestedRecordingPlan('s','studio',roster);
    expect(reviewRecordingPlan(plan,[]).issues).toContain('performer_not_in_roster');
  });
});
