import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {stageCablePath,animateStrapSpans} from './instrumentSecondaryMotion';

describe('concert instrument secondary movement',()=>{
  it('keeps cable endpoints attached and floor contact stable during a jump',()=>{
    const jack=new T.Vector3(1,2,0),input=new T.Vector3(-1,1.08,-1);
    const route=stageCablePath(jack,input,1.025,2,.4,0,false);
    const airborne=stageCablePath(jack.clone().add(new T.Vector3(0,.24,0)),input,1.025,2,.4,0,false);
    expect(route[0]).toEqual(jack);
    expect(route[6]).toEqual(input);
    expect(airborne[0].y).toBeCloseTo(2.24);
    expect(airborne[6]).toEqual(input);
    for(const i of [3,4,5]){
      expect(route[i].y).toBeCloseTo(1.025);
      expect(airborne[i].y).toBeCloseTo(1.025);
    }
    expect(jack.toArray()).toEqual([1,2,0]);
  });
  it('tightens lateral slack as the musician moves away from the input',()=>{
    const input=new T.Vector3(0,.08,0);
    const near=stageCablePath(new T.Vector3(1,1,0),input,.025,1,0,0,false);
    const far=stageCablePath(new T.Vector3(5,1,0),input,.025,1,0,0,false);
    expect(Math.abs(near[4].z)).toBeGreaterThan(Math.abs(far[4].z));
    expect(far[4].z).toBeCloseTo(0);
    expect(stageCablePath(new T.Vector3(1,1,0),input,.025,1,0,0,false)).toEqual(near);
  });
  it('moves strap free spans outward without moving anchors or shoulder contact',()=>{
    const rest=Array.from({length:7},(_,i)=>new T.Vector3(0,i*.1,0));
    const moving=animateStrapSpans(rest,1,.5,2.3,.24,.4,false);
    for(const i of [0,2,3,6])expect(moving[i]).toEqual(rest[i]);
    expect(moving[1].z).toBeGreaterThan(0);
    expect(moving[4].z).toBeLessThan(0);
    expect(moving[5].z).toBeLessThan(0);
    expect(moving.every(p=>Math.abs(p.z)<=.035)).toBe(true);
    expect(animateStrapSpans(rest,1,.5,2.3,.24,.4,true)).toEqual(rest);
    expect(rest.every(p=>p.z===0)).toBe(true);
  });
});
