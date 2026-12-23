import {describe,expect,it} from 'vitest';
import {bassTechnique} from './bassTechniques';
import {bassPluckCue} from './bassPhrasing';

describe('expressive bass playing',()=>{
  const sample=(t:number,genre='Rock',energy=1,progress=.5,enabled=true,section='chorus')=>bassTechnique(t,energy,section,progress,genre,enabled);
  const neutral={neckOffset:0,hammer:0,pull:0,slap:0,pop:0};
  it('slides up and back along the neck without discontinuous jumps',()=>{
    expect(sample(2).neckOffset).toBeCloseTo(.058);
    expect(sample(4.8).neckOffset).toBeCloseTo(-.034);
    expect(sample(0)).toEqual(neutral);
    expect(sample(16)).toEqual(neutral);
    for(let t=0;t<16;t+=.01){
      expect(Math.abs(sample(t).neckOffset)).toBeLessThanOrEqual(.058+1e-9);
      expect(Math.abs(sample(t+.001).neckOffset-sample(t).neckOffset)).toBeLessThan(.001);
    }
  });
  it('adds hammer-on and pull-off gestures in rests rather than competing with plucks',()=>{
    expect(sample(6.375).hammer).toBeGreaterThan(.9);
    expect(sample(6.875).pull).toBeGreaterThan(.9);
    for(let t=6;t<8;t+=.025)if(bassPluckCue(t).accent>0){
      expect(sample(t).hammer).toBe(0);
      expect(sample(t).pull).toBe(0);
    }
  });
  it('reserves slap-style accents for suitable genres and selected strings',()=>{
    expect(sample(10.125,'Funk').slap).toBeGreaterThan(0);
    expect(sample(11.125,'Funk').pop).toBeGreaterThan(0);
    expect(sample(10.125,'Rock').slap).toBe(0);
    expect(sample(11.125,'Metal').pop).toBe(0);
    expect(sample(10.375,'Funk').slap).toBe(0);
  });
  it('respects disabled motion, song boundaries and insufficient energy',()=>{
    expect(sample(2,'Rock',0)).toEqual(neutral);
    expect(sample(2,'Rock',1,0)).toEqual(neutral);
    expect(sample(2,'Rock',1,1)).toEqual(neutral);
    expect(sample(2,'Rock',1,.5,false)).toEqual(neutral);
    expect(sample(2,'Rock',1,.5,true,'release')).toEqual(neutral);
    expect(sample(NaN)).toEqual(neutral);
  });
});
