import {describe,expect,it} from 'vitest';
import {stageMistCue,stageMistPuff,stageMistTexture,STAGE_MIST_MAX} from './stageAtmosphere';

describe('stage-local mist',()=>{
  it('uses stronger haze in breakdowns and choruses than verses',()=>{
    const verse=stageMistCue('verse',.5,1,1,'Rock','high',true);
    const chorus=stageMistCue('chorus',.5,1,1,'Rock','high',true);
    const breakdown=stageMistCue('breakdown',.5,1,1,'Rock','high',true);
    expect(chorus.opacity).toBeGreaterThan(verse.opacity);
    expect(breakdown.opacity).toBeGreaterThan(chorus.opacity);
    expect(chorus.count).toBe(STAGE_MIST_MAX);
    expect(breakdown.beam).toBeLessThanOrEqual(1.18);
    expect(breakdown.opacity).toBeLessThanOrEqual(.085);
    expect(stageMistCue('chorus',.5,1,1,'Acoustic','high',true).opacity).toBeLessThan(chorus.opacity);
  });
  it('respects disabled and low quality modes, fades and explicit smoke cues',()=>{
    expect(stageMistCue('chorus',.5,1,1,'Rock','low',true,1)).toEqual({count:0,opacity:0,beam:1});
    expect(stageMistCue('chorus',.5,1,1,'Rock','high',false,1)).toEqual({count:0,opacity:0,beam:1});
    expect(stageMistCue('chorus',0,1,1,'Rock','high',true).opacity).toBe(0);
    expect(stageMistCue('chorus',1,1,1,'Rock','high',true).opacity).toBe(0);
    expect(stageMistCue('verse',.5,1,1,'Rock','balanced',true,1)).toMatchObject({count:4,opacity:.085});
    expect(stageMistCue('chorus',.5,1,0,'Rock','high',true).opacity).toBe(0);
  });
  it('keeps the smoke centres on the stage, low and deterministic',()=>{
    const p={stageWidth:12,stageDepth:8,stageHeight:1.5,outdoor:false};
    for(let i=0;i<STAGE_MIST_MAX;i++){
      for(let t=0;t<36;t+=.25){
        const puff=stageMistPuff(p,t,i);
        expect(Math.abs(puff.x)).toBeLessThan(p.stageWidth/2);
        expect(puff.z).toBeGreaterThan(.65-p.stageDepth);
        expect(puff.z).toBeLessThan(.65);
        expect(puff.y-puff.height/2).toBeGreaterThan(p.stageHeight);
        expect(puff.y+puff.height/2).toBeLessThan(p.stageHeight+1);
        expect(puff.alpha).toBeGreaterThanOrEqual(0);
        expect(puff.alpha).toBeLessThanOrEqual(1);
        expect(stageMistPuff(p,t,i)).toEqual(puff);
      }
    }
  });
  it('generates a transparent-edged reusable texture',()=>{
    const texture=stageMistTexture();
    const {data,width,height}=texture.image;
    expect(width).toBe(64);
    expect(height).toBe(64);
    expect(data[3]).toBe(0);
    expect(data[(32*64+32)*4+3]).toBeGreaterThan(100);
    texture.dispose();
  });
});
