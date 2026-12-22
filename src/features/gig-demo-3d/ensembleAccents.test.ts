import { describe,expect,it } from 'vitest';
import { ensembleCueClock,ensembleJump,ensembleLightLift,songLightPalette } from './ensembleAccents';

describe('ensemble accents',()=>{
  it('reserves occasional full cycles and keeps the jump window clear of the next cycle',()=>{
    expect(ensembleCueClock(2,10,12,0).reserved).toBe(false);
    expect(ensembleCueClock(3,9.8,12,0).elapsed).toBeUndefined();
    expect(ensembleCueClock(3,10.4,12,0).elapsed).toBeCloseTo(.5);
    expect(ensembleCueClock(3,11.2,12,0).elapsed).toBeUndefined();
    expect(ensembleCueClock(3,4,6,0).reserved).toBe(false);
    expect(ensembleCueClock(2,10.4,12,1).reserved).toBe(true);
  });
  it('synchronizes airborne performers while retaining role and identity differences',()=>{
    const at=(time:number,phase:number,role='guitar')=>ensembleJump(time,phase,role,.95,.5,'Rock',true)!;
    expect(at(.5,0).lift).toBeGreaterThan(.15);
    expect(at(.5,1,'vocals').lift).toBeGreaterThan(.15);
    expect(at(.5,2,'bass').lift).toBeLessThan(at(.5,1,'vocals').lift);
    expect(at(.5,0)).not.toEqual(at(.5,1));
    expect(at(1.15,0).lift+at(1.15,0).crouch).toBe(0);
    expect(ensembleJump(.5,0,'drums',.95,.5,'Rock',true)).toBeNull();
    expect(ensembleJump(.5,0,'guitar',.95,.5,'Jazz',true)).toBeNull();
    expect(ensembleJump(.5,0,'guitar',.95,.5,'Rock',false)).toBeNull();
    expect(ensembleJump(.5,0,'guitar',.4,.5,'Rock',true)).toBeNull();
  });
  it('has a gradual lighting lift with no residual effect outside the cue',()=>{
    expect(ensembleLightLift(0,false)).toBe(0);
    expect(ensembleLightLift(.14,false)).toBeCloseTo(.5);
    expect(ensembleLightLift(.5,false)).toBe(1);
    expect(ensembleLightLift(1.15,false)).toBeCloseTo(0);
    expect(ensembleLightLift(.5,true)).toBe(0);
    expect(ensembleLightLift(undefined,false)).toBe(0);
  });
});
describe('per-song light palette',()=>{
  it('is stable through a song but varies between songs',()=>{
    const colors=Array.from({length:20},(_,i)=>songLightPalette('song-'+i,'Rock','chorus',.5,false)!);
    expect(new Set(colors.map(c=>c.left)).size).toBeGreaterThan(1);
    const verse=songLightPalette('song-1','Rock','verse',.5,false)!;
    const chorus=songLightPalette('song-1','Rock','chorus',.5,false)!;
    expect(verse.left).toBe(chorus.left);
    expect(verse.right).toBe(chorus.right);
    expect(chorus.mix).toBeGreaterThan(verse.mix);
    expect(songLightPalette('song-1','Rock','chorus',0,false)?.mix).toBe(0);
    expect(songLightPalette('song-1','Rock','chorus',1,false)?.mix).toBe(0);
    expect(songLightPalette('song-1','Jazz','chorus',.5,false)!.mix).toBeLessThan(chorus.mix);
    expect(songLightPalette('song-1','Rock','chorus',.5,true)).toBeNull();
  });
});
