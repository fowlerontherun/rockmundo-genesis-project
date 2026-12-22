import {describe,expect,it} from 'vitest';
import {expressiveVocal,stickFlourish} from './expressivePerformance';

describe('anchored drumstick flourishes',()=>{
  it('raises one hand and alternates sides across phrases',()=>{
    const at=(t:number)=>stickFlourish(t,0,'chorus',.5,.95,true);
    expect(at(3)).toBeNull();
    expect(at(3.725)?.side).toBe('L');
    expect(at(19.725)?.side).toBe('R');
    expect(at(3.725)?.lift).toBeCloseTo(.14);
    expect(at(3.725)?.angle).toBeCloseTo(1.12);
    expect(at(4.3)).toBeNull();
    expect(at(3.725)).toEqual(at(3.725));
  });
  it('does not flourish during quiet verses, disabled motion or low energy',()=>{
    expect(stickFlourish(3.725,0,'verse',.5,.95,true)).toBeNull();
    expect(stickFlourish(3.725,0,'chorus',.5,.95,false)).toBeNull();
    expect(stickFlourish(3.725,0,'chorus',.5,.2,true)).toBeNull();
    expect(stickFlourish(3.725,0,'chorus',1,.95,true)).toBeNull();
  });
});
describe('expressive singing',()=>{
  const phrase={singing:.8,opening:.5,breath:.2,width:.9};
  it('strengthens chorus vowels and reduces opening during breakdowns',()=>{
    const chorus=expressiveVocal(phrase,1,0,'chorus',.5,.9,true);
    const quiet=expressiveVocal(phrase,1,0,'breakdown',.5,.9,true);
    expect(chorus.opening).toBeGreaterThan(phrase.opening);
    expect(quiet.opening).toBeLessThan(phrase.opening);
    expect(chorus.micDistance).toBeGreaterThan(0);
    expect(quiet.micDistance).toBe(0);
    expect(chorus.head).toBeLessThan(0);
    expect(chorus.chest).toBeGreaterThan(0);
  });
  it('retains harmony participation and breath breaks',()=>{
    const silent={singing:0,opening:0,breath:1,width:1};
    const pose=expressiveVocal(silent,1,0,'chorus',.5,1,true);
    expect(pose.opening).toBe(0);
    expect(pose.singing).toBe(0);
    expect(pose.micDistance).toBe(0);
    expect(pose.chest).toBeCloseTo(.028);
    expect(expressiveVocal(phrase,1,0,'chorus',.5,.9,false)).toEqual({...phrase,chest:0,head:0,micDistance:0});
  });
});
