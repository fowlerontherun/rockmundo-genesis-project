import {describe,expect,it} from 'vitest';
import {automaticSingalong,singalongPose,audienceResponseWeight} from './audienceInteraction';

describe('singer-led audience interaction',()=>{
  it('invites only in an eligible energetic chorus and keeps replay timing deterministic',()=>{
    const at=(time:number)=>automaticSingalong(time,'chorus',.5,.95,'Rock',true);
    expect(at(15)).toBeNull();
    expect(at(18)).toEqual({progress:.5,strength:1});
    expect(at(20)).toBeNull();
    expect(at(42)).toEqual(at(18));
    expect(automaticSingalong(18,'verse',.5,.95,'Rock',true)).toBeNull();
    expect(automaticSingalong(18,'chorus',.5,.95,'Acoustic',true)).toBeNull();
    expect(automaticSingalong(18,'chorus',.5,.3,'Rock',true)).toBeNull();
    expect(automaticSingalong(18,'chorus',.5,.95,'Rock',false)).toBeNull();
  });
  it('invites first, then offers the microphone and returns to neutral',()=>{
    expect(singalongPose(0)).toEqual({invite:0,response:0});
    expect(singalongPose(.2).invite).toBeCloseTo(1);
    expect(singalongPose(.2).response).toBe(0);
    expect(singalongPose(.5).response).toBeCloseTo(1);
    expect(singalongPose(1)).toEqual({invite:0,response:0});
    expect(singalongPose(.5,.4).response).toBeCloseTo(.4);
  });
  it('delays more distant fans, limits the reach and fades away',()=>{
    expect(audienceResponseWeight(0,.5,.25,30)).toBeGreaterThan(.5);
    expect(audienceResponseWeight(20,.5,.25,30)).toBe(0);
    expect(audienceResponseWeight(20,.5,.6,30)).toBeGreaterThan(0);
    expect(audienceResponseWeight(30,.5,.6,30)).toBe(0);
    expect(audienceResponseWeight(0,.5,1,30)).toBe(0);
    expect(audienceResponseWeight(0,.5,.6,30,0)).toBe(0);
  });
});
