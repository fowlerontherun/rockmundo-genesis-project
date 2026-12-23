import {describe,expect,it} from 'vitest';
import {phoneLight} from './phoneLights';
describe('individual audience phone lights',()=>{
  it('varies brightness and tint by fan identity without changing replay state',()=>{
    const a=phoneLight(12,.1,1),b=phoneLight(12,.9,1);
    expect(a.brightness).toBeLessThan(b.brightness);
    expect(a.warmth).toBeLessThan(b.warmth);
    expect(phoneLight(12,.1,1)).toEqual(a);
  });
  it('uses a gradual pulse and respects cue visibility',()=>{
    for(let t=0;t<30;t+=.05){
      const a=phoneLight(t,.8,1),b=phoneLight(t+.05,.8,1);
      expect(a.brightness).toBeGreaterThan(0);
      expect(a.brightness).toBeLessThanOrEqual(.86);
      expect(Math.abs(a.brightness-b.brightness)).toBeLessThan(.01);
    }
    expect(phoneLight(10,.5,0).brightness).toBe(0);
    expect(phoneLight(10,.5,.5).brightness).toBeCloseTo(phoneLight(10,.5,1).brightness*.5);
    expect(phoneLight(NaN,NaN,NaN).brightness).toBe(0);
  });
});
