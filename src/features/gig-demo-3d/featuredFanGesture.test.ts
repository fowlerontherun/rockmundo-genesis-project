import {describe,expect,it} from 'vitest';
import {featuredFanGesture,featuredArmMask} from './featuredFanGesture';

describe('featured musician audience gestures',()=>{
  const at=(p:number,local:number)=>6.4-(p*19)%6.4+local;
  it('eases individual gestures and selects a stable arm',()=>{
    const left=featuredFanGesture(1,.5,at(.5,1.4),true)!;
    const right=featuredFanGesture(1,.8,at(.8,1.4),true)!;
    expect(left.mode).toBe(12);
    expect(right.mode).toBe(13);
    expect(left.weight).toBeGreaterThan(0);
    expect(right.weight).toBeGreaterThan(left.weight);
    expect(featuredFanGesture(1,.5,at(.5,0),true)).toBeNull();
    expect(featuredFanGesture(1,.5,at(.5,3),true)).toBeNull();
    expect(featuredFanGesture(1,.8,at(.8,1.4),true)).toEqual(right);
    expect(featuredFanGesture(1,.8,at(.8,1.4)+6.4,true)?.weight).toBeCloseTo(right.weight);
  });
  it('leaves reserved fans, weak focus and explicit exclusions alone',()=>{
    expect(featuredFanGesture(1,.1,at(.1,1.4),true)).toBeNull();
    expect(featuredFanGesture(.1,.8,at(.8,1.4),true)).toBeNull();
    expect(featuredFanGesture(1,.8,at(.8,1.4),false)).toBeNull();
    expect(featuredFanGesture(NaN,.8,1,true)).toBeNull();
    expect(featuredFanGesture(1,.8,NaN,true)).toBeNull();
    const simultaneous=Array.from({length:100},(_,i)=>featuredFanGesture(1,i/100,10,true)).filter(Boolean);
    expect(simultaneous.length).toBeGreaterThan(0);
    expect(simultaneous.length).toBeLessThan(50);
  });
  it('feathers the selected arm without moving the opposite side',()=>{
    expect(featuredArmMask(.3,12)).toBe(1);
    expect(featuredArmMask(-.3,12)).toBe(0);
    expect(featuredArmMask(-.3,13)).toBe(1);
    expect(featuredArmMask(.3,13)).toBe(0);
    expect(featuredArmMask(0,12)).toBe(0);
    expect(featuredArmMask(.165,12)).toBeCloseTo(.5);
  });
});
