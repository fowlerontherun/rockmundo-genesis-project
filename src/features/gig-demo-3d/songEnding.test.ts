import {describe,expect,it} from 'vitest';
import {songEndingPlayingGain,songEndingPose} from './songEnding';

describe('coordinated song endings',()=>{
  const neutral={bow:0,nod:0,wave:0,stickRaise:0};
  it('fades playing energy monotonically and does not restart during applause',()=>{
    expect(songEndingPlayingGain(0)).toBe(1);
    expect(songEndingPlayingGain(.16)).toBeCloseTo(.5);
    expect(songEndingPlayingGain(.32)).toBe(0);
    expect(songEndingPlayingGain(1)).toBe(0);
    expect(songEndingPlayingGain(NaN)).toBe(0);
    for(let i=0;i<100;i++)expect(songEndingPlayingGain((i+1)/100)).toBeLessThanOrEqual(songEndingPlayingGain(i/100));
  });
  it('coordinates brief nods and distinct instrument-safe salutes',()=>{
    const singer=songEndingPose(.6,0,'vocals','voice',false,true);
    const drummer=songEndingPose(.6,0,'drums','kit',true,true);
    const guitarist=songEndingPose(.6,0,'guitar','strum',false,true);
    expect(singer.wave).toBeGreaterThan(0);
    expect(drummer.stickRaise).toBeGreaterThan(0);
    expect(drummer.bow).toBeLessThan(guitarist.bow);
    expect(guitarist.nod).toBeGreaterThan(0);
    expect(guitarist.wave).toBe(0);
    expect(guitarist.stickRaise).toBe(0);
    expect(songEndingPose(.6,0,'vocals','strum',false,true).wave).toBe(0);
    expect(songEndingPose(.6,0,'vocals','voice',true,true).wave).toBe(0);
  });
  it('stays neutral at boundaries and when disabled',()=>{
    for(const phase of [0,1,2,3,4,5,6]){
      expect(songEndingPose(0,phase,'vocals','voice',false,true)).toEqual(neutral);
      expect(songEndingPose(1,phase,'vocals','voice',false,true)).toEqual(neutral);
      expect(songEndingPose(.6,phase,'vocals','voice',false,false)).toEqual(neutral);
    }
    expect(songEndingPose(NaN,0,'vocals','voice',false,true)).toEqual(neutral);
    expect(songEndingPose(.32,Math.PI/2,'vocals','voice',false,true).nod).toBeLessThan(songEndingPose(.32,-Math.PI/2,'vocals','voice',false,true).nod);
  });
});
