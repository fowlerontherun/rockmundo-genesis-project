import {describe,expect,it} from 'vitest';
import {secondaryMotion,blendHem} from './secondaryMotion';

describe('responsive secondary performer motion',()=>{
  const sample=(speed:number,distance=1.2)=>secondaryMotion(3,.3,speed,distance,undefined,null,null,0,true);
  it('increases rear hair movement and hem response when running',()=>{
    const walk=sample(.8),run=sample(2.4);
    expect(run.hairBack).toBeGreaterThan(walk.hairBack);
    expect(run.hem).toBeGreaterThan(walk.hem);
    expect(run).toEqual(sample(2.4));
    expect(sample(0).blend).toBe(0);
  });
  it('responds to turn direction and releases at turn endpoints',()=>{
    const at=(direction:number,progress:number)=>secondaryMotion(3,.3,0,0,{fromYaw:0,toYaw:direction*Math.PI,progress},null,null,0,true);
    expect(at(1,.5).hairSide).toBeLessThan(0);
    expect(at(-1,.5).hairSide).toBeGreaterThan(0);
    expect(at(1,0).blend).toBe(0);
    expect(at(1,1).blend).toBe(0);
  });
  it('responds differently to lift, landing and a deep solo pose',()=>{
    const air=secondaryMotion(3,0,0,0,undefined,{crouch:0,lift:.22,tuck:.06,pitch:.1,roll:0},null,0,true);
    const landing=secondaryMotion(3,0,0,0,undefined,{crouch:.11,lift:0,tuck:0,pitch:.1,roll:0},null,0,true);
    expect(air.hairBack).toBeGreaterThan(0);
    expect(landing.hairBack).toBeLessThan(0);
    expect(secondaryMotion(3,0,0,0,undefined,null,null,1,true).hem).toBeGreaterThan(.5);
  });
  it('bounds outward morph weights and respects disabled or invalid input',()=>{
    const disabled=secondaryMotion(3,0,2.4,1,undefined,null,null,1,false);
    expect(disabled.blend).toBe(0);
    expect(disabled.hem).toBe(0);
    expect(secondaryMotion(NaN,0,2,1,undefined,null,null,0,true)).toEqual(disabled);
    for(let t=0;t<10;t+=.05){
      const motion=secondaryMotion(t,.2,3,t,undefined,null,null,0,true);
      const hem=blendHem([.5,.35],motion,t,.2);
      expect(hem.every(v=>v>=0&&v<=1)).toBe(true);
      expect(hem[0]+hem[1]).toBeLessThanOrEqual(1.000001);
      expect(Math.abs(motion.cord)).toBeLessThanOrEqual(.18);
    }
  });
});
