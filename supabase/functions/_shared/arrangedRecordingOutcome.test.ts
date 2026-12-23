import {describe,it,expect} from 'vitest';
import {calculateArrangedRecordingOutcome,resolveRecordingTrack,ARRANGED_RECORDING_BALANCE_VERSION} from './arrangedRecordingOutcome';
import {calculateRecordingOutcome} from './recordingOutcomeCalculator';
const base={sessionId:'session',songId:'song',sourceSongQuality:600,effortHours:8,seed:'fixed'};
const guitar={id:'g',performerId:'p',role:'Electric Guitar',kind:'instrument' as const};
const keys={id:'k',performerId:'p',role:'Keyboards',kind:'instrument' as const};
const vocals={id:'v',performerId:'p',role:'Lead Vocals',kind:'vocal' as const};
const observation={profileId:'p',accepted:true,attended:true,skills:{instruments_basic_electric_guitar:20,instruments_professional_electric_guitar:15,instruments_basic_classical_piano:10,instruments_basic_vocal_performance:15},attributes:{}};
describe('arranged recording outcomes',()=>{
  it('scores explicitly arranged instrumental songs without forcing vocals, drums or bass',()=>{
    const result=calculateArrangedRecordingOutcome(base,[guitar],[observation]);
    expect(result.balanceVersion).toBe(ARRANGED_RECORDING_BALANCE_VERSION);
    expect(result.warnings).toEqual([]);
    expect(result.xpAwards).toMatchObject([{profileId:'p',skill:'instruments_professional_electric_guitar'}]);
  });
  it('uses only unlocked tiers of the actual instrument skill track',()=>{
    const track=resolveRecordingTrack('Electric Guitar','instrument',{instruments_basic_electric_guitar:10,instruments_professional_electric_guitar:20});
    expect(track.skill).toBe('instruments_basic_electric_guitar');
    expect(track.score).toBeCloseTo(100/6);
    expect(resolveRecordingTrack('Keyboards','instrument',observation.skills).skill).toBe('instruments_basic_classical_piano');
  });
  it('records separate parts and bounds total XP for overdubs',()=>{
    const one=calculateArrangedRecordingOutcome(base,[guitar],[observation]);
    const many=calculateArrangedRecordingOutcome(base,[guitar,keys,vocals],[observation]);
    expect(many.breakdown.performerBreakdowns).toHaveLength(3);
    expect(many.xpAwards.map(a=>a.skill)).toEqual(['instruments_professional_electric_guitar','instruments_basic_classical_piano','instruments_basic_vocal_performance']);
    expect(many.xpAwards.reduce((sum,a)=>sum+a.amount,0)).toBeLessThanOrEqual(one.xpAwards[0].amount);
  });
  it('does not credit unaccepted or absent players',()=>{
    const result=calculateArrangedRecordingOutcome(base,[guitar,{...keys,performerId:'absent'}],[observation,{...observation,profileId:'absent',attended:false}]);
    expect(result.warnings.join(' ')).toContain('Missing arranged part:');
    expect(result.xpAwards.every(a=>a.profileId==='p')).toBe(true);
  });
  it('permits distinct performers playing the same arranged instrument',()=>{
    const result=calculateArrangedRecordingOutcome(base,[guitar,{...guitar,id:'g2',performerId:'p2'}],[observation,{...observation,profileId:'p2'}]);
    expect(result.warnings).toEqual([]);
    expect(result.breakdown.performerBreakdowns).toHaveLength(2);
  });
  it('rejects duplicate IDs, duplicate roles and unsupported tracks',()=>{
    expect(()=>calculateArrangedRecordingOutcome(base,[guitar,guitar],[observation])).toThrow();
    expect(()=>calculateArrangedRecordingOutcome(base,[guitar,{...guitar,id:'g2'}],[observation])).toThrow();
    expect(()=>calculateArrangedRecordingOutcome(base,[{...guitar,role:'manager'}],[observation])).toThrow();
  });
  it('preserves legacy role handling and existing outcome replay',()=>{
    const legacy=calculateRecordingOutcome({...base,requiredRoles:['lead_vocals'],performers:[{...observation,role:'lead_vocals'}]});
    expect(legacy.xpAwards[0].skill).toBe('vocals');
    const saved=calculateArrangedRecordingOutcome(base,[guitar],[observation]);
    expect(calculateArrangedRecordingOutcome({...base,existingOutcome:saved},[keys],[])).toBe(saved);
  });
});
