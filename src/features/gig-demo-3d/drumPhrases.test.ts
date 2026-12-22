import {describe,expect,it} from 'vitest';
import {drumPhrase} from './drumPhrases';

describe('alternating drum phrases',()=>{
  const at=(t:number,side=1)=>drumPhrase(t,side,'chorus',.5,.95,true);
  it('moves hands independently during a fill with a raised travel arc',()=>{
    expect(at(2)).toBeNull();
    expect(at(6.5)?.target).not.toEqual(at(6.5,-1)?.target);
    expect(at(6.625)?.lift).toBeGreaterThan(at(6.5)?.lift ?? 0);
    expect(at(6.625)?.target).not.toEqual(at(6.5)?.target);
    expect(at(6.625)).toEqual(at(6.625));
    expect(at(8)).toBeNull();
  });
  it('keeps target continuity across stroke boundaries',()=>{
    const a=at(6.749999)?.target ?? [], b=at(6.75)?.target ?? [];
    expect(a.length).toBe(3);
    a.forEach((x,i)=>expect(x).toBeCloseTo(b[i]));
  });
  it('excludes reduced motion and quiet sections',()=>{
    expect(drumPhrase(6.5,1,'verse',.5,.95,true)).toBeNull();
    expect(drumPhrase(6.5,1,'chorus',.5,.95,false)).toBeNull();
    expect(drumPhrase(6.5,1,'chorus',.5,.2,true)).toBeNull();
  });
});
