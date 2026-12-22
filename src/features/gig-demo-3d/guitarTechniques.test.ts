import {describe,expect,it} from 'vitest';
import {guitarTechnique,frettedStringDeflection} from './guitarTechniques';

describe('electric guitar solo techniques',()=>{
 const at=(t:number)=>guitarTechnique(t,0,.95,.5,true);
 it('alternates slide, bend, vibrato and legato gestures',()=>{
  expect(at(1).neckOffset).toBeCloseTo(.068);
  expect(at(1).bend).toBe(0);
  expect(at(3.5).bend).toBeGreaterThan(.012);
  expect(at(3.5).lateral).toBeLessThan(0);
  expect(at(5).pull).toBeCloseTo(1);
  expect(at(5.125).hammer).toBeCloseTo(1);
  expect(at(7).neckOffset).toBe(0);
  expect(at(7).bend).toBe(0);
 });
 it('keeps bridge and nut fixed and bends near the fret',()=>{
  expect(frettedStringDeflection(0,.7,.012)).toBeCloseTo(0);
  expect(frettedStringDeflection(1,.7,.012)).toBeCloseTo(0);
  expect(frettedStringDeflection(.7,.7,.012)).toBeCloseTo(-.012);
  expect(frettedStringDeflection(.35,.7,.012)).toBeCloseTo(-.006);
 });
 it('respects disabled motion and section boundaries and is replay deterministic',()=>{
  expect(guitarTechnique(3.5,0,.95,.5,false).bend).toBe(0);
  expect(guitarTechnique(3.5,0,.95,1,true).bend).toBe(0);
  expect(at(3.5)).toEqual(at(3.5));
  for(let t=0;t<8;t+=.01){
   expect(at(t).bend).toBeLessThanOrEqual(.015);
   expect(Math.abs(at(t).neckOffset)).toBeLessThanOrEqual(.068);
  }
 });
});
