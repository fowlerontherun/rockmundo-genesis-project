import {describe,it,expect} from 'vitest';
import {prepareBookingArrangement,validateBookingArrangement,buildBookingArrangementSnapshot} from './bookingArrangement';
import {suggestedRecordingPlan} from './recordingPlan';
const roster=[{id:'m',profile_id:'p',instrument_role:'Electric Guitar',vocal_role:'Lead Vocals'}];
const scope={profileId:'p',songId:'s',bandId:'b'};
const context={scope,roster,bookedProfileIds:['p'],consentedProfileIds:['p'],version:'standard' as const};
const plan=suggestedRecordingPlan('s','studio',roster);
const shared={...plan,source:'shared' as const,revision:3};
describe('Stagecraft booking arrangement contract',()=>{
  it('retains provenance only for an unedited shared revision',()=>{
    expect(prepareBookingArrangement(shared,false)).toMatchObject({source:'shared',revision:3});
    expect(prepareBookingArrangement(shared,true)).toMatchObject({source:'custom',revision:null});
  });
  it('requires a matching locked shared revision and content',()=>{
    const request=prepareBookingArrangement(shared,false);
    expect(validateBookingArrangement(request,context,{revision:3,draft:plan.draft})).toEqual(plan.draft);
    expect(()=>validateBookingArrangement(request,context,{revision:4,draft:plan.draft})).toThrow('stale_shared_revision');
    expect(()=>validateBookingArrangement(request,context,{revision:3,draft:{...plan.draft,plan:{...plan.draft.plan,parts:[plan.draft.plan.parts[0]]}}})).toThrow('shared_revision_mismatch');
  });
  it('rejects performers skipped by the booking',()=>{
    expect(()=>validateBookingArrangement(prepareBookingArrangement(plan,false),{...context,bookedProfileIds:[]})).toThrow('performer_not_booked');
  });
  it('does not infer consent from band membership or attendance',()=>{
    expect(()=>validateBookingArrangement(prepareBookingArrangement(plan,false),{...context,consentedProfileIds:[]})).toThrow('performer_consent_missing');
  });
  it('rejects wrong recording variant and stale roster',()=>{
    const request=prepareBookingArrangement(plan,false);
    expect(()=>validateBookingArrangement(request,{...context,version:'acoustic'})).toThrow('invalid_arrangement');
    expect(()=>validateBookingArrangement(request,{...context,roster:[]})).toThrow('invalid_arrangement');
  });
  it('constructs a frozen snapshot distinct from the editable draft',()=>{
    const result=buildBookingArrangementSnapshot('booked',prepareBookingArrangement(plan,false),context);
    expect(result).toMatchObject({bookingId:'booked',songId:'s',scopeId:'b',revision:null,bookedProfileIds:['p']});
    expect(result.parts).not.toBe(plan.draft.plan.parts);
    expect(Object.isFrozen(result.parts[0])).toBe(true);
    expect(Object.isFrozen(result)).toBe(true);
  });
});
