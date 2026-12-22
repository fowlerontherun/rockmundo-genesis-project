import {describe,expect,it} from 'vitest';
import {soloKneelAmount,kneelGeometry,instrumentReflectionMultiplier} from './soloKneel';

describe('featured guitar solo kneel',()=>{
  it('descends smoothly, holds and recovers, only during eligible solos',()=>{
    const at=(p:number)=>soloKneelAmount('solo',p,.9,'Rock',true);
    expect(at(.1)).toBe(0);
    expect(at(.28)).toBeCloseTo(.5);
    expect(at(.5)).toBeCloseTo(1);
    expect(at(.805)).toBeCloseTo(.5);
    expect(at(1)).toBe(0);
    expect(soloKneelAmount('verse',.5,.9,'Rock',true)).toBe(0);
    expect(soloKneelAmount('solo',.5,.9,'Jazz',true)).toBe(0);
    expect(soloKneelAmount('solo',.5,.9,'Rock',false)).toBe(0);
  });
  it('calculates knee and ankle targets using different leg lengths',()=>{
    for(const [hip,thigh,shin] of [[.85,.42,.42],[.99,.49,.46],[.72,.35,.34]]){
      const plan=kneelGeometry(hip,thigh,shin)!;
      expect(plan.drop).toBeGreaterThan(0);
      expect(Math.hypot(hip-plan.drop-plan.kneeY,plan.kneeForward)).toBeCloseTo(thigh);
      expect(Math.hypot(plan.rearReach,plan.kneeY-plan.ankleY)).toBeCloseTo(shin);
      expect(plan.ankleY).toBeGreaterThan(0);
    }
    expect(kneelGeometry(.9,0,.4)).toBeNull();
  });
});
describe('instrument reflections',()=>{
  it('boosts lacquer and hardware while preserving matte material and bounded brightness',()=>{
    const ambient=.28;
    expect(instrumentReflectionMultiplier(.85,0,0,ambient)).toBe(ambient);
    const polished=instrumentReflectionMultiplier(.24,.23,.7,ambient);
    expect(polished).toBeGreaterThan(ambient);
    expect(polished).toBeLessThanOrEqual(.62);
    expect(instrumentReflectionMultiplier(.75,.23,.7,ambient)).toBeLessThan(polished);
    expect(instrumentReflectionMultiplier(.18,.9,0,ambient)).toBeGreaterThan(polished);
  });
});
