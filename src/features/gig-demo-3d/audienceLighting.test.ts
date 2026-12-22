import {describe,expect,it} from 'vitest';
import {audienceSweepFixture,audienceSweepCue} from './audienceLighting';
import {resolveVenueProfile} from './venueProfile';
import {productionLayout,stageLightPositions} from './venueProduction';
import {planVenueLighting,concertShadowIndices} from './venueLightShow';

describe('localized audience lighting',()=>{
  const p=resolveVenueProfile({type:'stadium'});
  it('uses one existing rear non-shadowed fixture and no small-venue light',()=>{
    const positions=stageLightPositions(p);
    const plan=planVenueLighting(p,positions,productionLayout(p).tier,'high');
    const physical=plan.spotlightIndices.map(i=>positions[i]);
    const shadows=concertShadowIndices(p,physical);
    const index=audienceSweepFixture(p,physical,shadows,plan.baseBeamCount);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(plan.baseBeamCount);
    expect(shadows).not.toContain(index);
    expect(physical[index][2]).toBeLessThanOrEqual(.65-p.stageDepth*.4);
    expect(audienceSweepFixture(resolveVenueProfile({type:'dive_bar'}),physical,[],4)).toBe(-1);
  });
  it('sweeps slowly across an occupied audience and alternates direction',()=>{
    const at=(t:number)=>audienceSweepCue(p,t,'chorus',.5,1,.9,true);
    expect(at(10)).toBeNull();
    expect(at(12)!.target[0]).toBeLessThan(0);
    expect(at(15)!.target[0]).toBeGreaterThan(0);
    expect(at(36)!.target[0]).toBeCloseTo(-at(12)!.target[0]);
    expect(at(17)).toBeNull();
    for(let t=10.2;t<16.8;t+=.1){
      const cue=at(t);
      if(!cue)continue;
      expect(Math.abs(cue.target[0])).toBeLessThan(p.crowdWidth/2);
      expect(cue.target[2]).toBeGreaterThan(2.15);
      expect(cue.target[2]).toBeLessThan(p.crowdDepth+2.15);
      expect(cue.intensity).toBeLessThan(1);
      expect(cue.blend).toBeLessThanOrEqual(1);
      expect(at(t)).toEqual(cue);
    }
  });
  it('respects quiet sections, low attendance, motion restrictions and song boundaries',()=>{
    expect(audienceSweepCue(p,13,'verse',.5,1,1,true)).toBeNull();
    expect(audienceSweepCue(p,13,'chorus',.5,1,.1,true)).toBeNull();
    expect(audienceSweepCue(p,13,'chorus',.5,.3,1,true)).toBeNull();
    expect(audienceSweepCue(p,13,'chorus',.5,1,1,false)).toBeNull();
    expect(audienceSweepCue(p,13,'chorus',0,1,1,true)).toBeNull();
    expect(audienceSweepCue(p,13,'chorus',1,1,1,true)).toBeNull();
  });
});
