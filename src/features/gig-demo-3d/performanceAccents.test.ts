import { describe, expect, it } from 'vitest';
import { performanceAccent, stageJump, continuousStringStroke } from './performanceAccents';

describe('expressive band performance', () => {
  it('anticipates a jump, leaves the floor, and bends knees on landing', () => {
    expect(stageJump(0,.24).lift).toBe(0);
    expect(stageJump(.115,.24).crouch).toBeCloseTo(.11);
    const apex=.23+Math.sqrt(8*.24/9.81)/2;
    expect(stageJump(apex,.24).lift).toBeCloseTo(.24);
    expect(stageJump(apex,.24).tuck).toBeCloseTo(.08);
    expect(stageJump(.85,.24).crouch).toBeGreaterThan(0);
    expect(stageJump(.96,.24).lift).toBe(0);
    expect(stageJump(.96,.24).crouch).toBeCloseTo(0);
  });
  it('varies the groove and jump schedule by performer, role and genre', () => {
    const sample=(time:number,phase=0,role='guitar',genre='Rock',enabled=true,allowJump=true,section='chorus') =>
      performanceAccent(time,time,phase,.95,role,section,.5,genre,enabled,allowJump);
    const frames=Array.from({length:180},(_,i)=>i/20);
    expect(frames.some(t=>sample(t).lift>.1)).toBe(true);
    expect(frames.some(t=>sample(t).lift>.1 && sample(t,1).lift===0)).toBe(true);
    expect(frames.every(t=>sample(t,0,'bass').lift===0)).toBe(true);
    expect(frames.every(t=>sample(t,0,'guitar','Jazz').lift===0)).toBe(true);
    expect(frames.every(t=>sample(t,0,'guitar','Rock',true,false).lift===0)).toBe(true);
    expect(frames.every(t=>sample(t,0,'guitar','Rock',false).crouch===0)).toBe(true);
    expect(frames.every(t=>sample(t,0,'drums').lift===0)).toBe(true);
    expect(frames.every(t=>sample(t,0,'guitar','Rock',true,true,'release').crouch===0)).toBe(true);
    expect(sample(.45)).toEqual(sample(.45));
  });
  it('keeps strumming continuous between endpoints, including rests', () => {
    expect(continuousStringStroke(1,1,0,-1,false)).toBe(-1);
    expect(continuousStringStroke(1,1,.36,-1,false)).toBeCloseTo(0);
    expect(continuousStringStroke(1,1,1,-1,false)).toBe(1);
    expect(continuousStringStroke(-1,.8,0,1,false)).toBe(1);
    expect(continuousStringStroke(-1,.8,1,1,false)).toBeCloseTo(-.8);
    expect(continuousStringStroke(-1,0,.6,1,false)).toBe(1);
  });
});
