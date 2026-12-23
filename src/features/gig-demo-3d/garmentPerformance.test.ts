import {describe,expect,it} from 'vitest';
import {sleeveCreases,performanceHem,fabricReflection} from './garmentPerformance';
import type {SecondaryMotion} from './secondaryMotion';

const motion=(hem:number,blend:number):SecondaryMotion=>({hairSide:0,hairBack:0,hem,cord:0,necklace:0,blend});
describe('concert garment performance',()=>{
  it('preserves individual creases and limits overlapping shoulder/elbow movement',()=>{
    expect(sleeveCreases(.8,.2)).toEqual([.8,.2]);
    expect(sleeveCreases(1,0)).toEqual([1,0]);
    const [bend,raise]=sleeveCreases(1,1);
    expect(bend+raise).toBeCloseTo(1.45);
    expect(bend).toBeGreaterThan(raise);
    expect(sleeveCreases(NaN,-1)).toEqual([0,0]);
  });
  it('blends rather than stacks outward hem movement and supports faster travel',()=>{
    expect(performanceHem(.4,motion(0,0),0,false)).toBe(.4);
    expect(performanceHem(.4,motion(1,1),2.2,false)).toBeGreaterThan(performanceHem(.4,motion(1,1),.5,false));
    expect(performanceHem(1,motion(1,1),2.2,false)).toBeLessThanOrEqual(1);
    expect(performanceHem(.4,motion(1,1),2.2,true)).toBe(0);
  });
  it('retains matte materials and adds only bounded highlights to polished clothing',()=>{
    expect(fabricReflection(.9,0,.28)).toBe(.28);
    expect(fabricReflection(.2,0,.28)).toBe(.28);
    expect(fabricReflection(.12,.9,.28)).toBeGreaterThan(.28);
    expect(fabricReflection(.12,.9,.28)).toBeLessThanOrEqual(.42);
    expect(fabricReflection(.12,.9,1)).toBe(1);
  });
});
