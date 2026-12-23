import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {stageScreenCue,screenSongSeed,bindStageScreenMotion} from './stageScreenMotion';

describe('animated concert LED screens',()=>{
  const cue=(section:'chorus'|'verse'|'breakdown',genre='Rock')=>stageScreenCue('song-1',12,section,.5,1,1,genre,true);
  it('uses stable song identities and distinct genre patterns',()=>{
    expect(screenSongSeed('song-1')).toBe(screenSongSeed('song-1'));
    expect(screenSongSeed('song-1')).not.toBe(screenSongSeed('song-2'));
    expect(cue('chorus','Metal').pattern).toBe(0);
    expect(cue('chorus','Pop').pattern).toBe(1);
    expect(cue('chorus','Acoustic').pattern).toBe(2);
  });
  it('adjusts motion by song section while keeping brightness bounded',()=>{
    expect(cue('chorus').amount).toBeGreaterThan(cue('verse').amount);
    expect(cue('verse').amount).toBeGreaterThan(cue('breakdown').amount);
    expect(cue('chorus').emissive).toBeCloseTo(.65);
    for(const progress of [0,1])expect(stageScreenCue('x',12,'chorus',progress,1,1,'Rock',true).amount).toBe(0);
    expect(stageScreenCue('x',12,'chorus',.5,1,1,'Rock',false)).toMatchObject({time:0,amount:0,emissive:.42});
    expect(stageScreenCue('x',12,'chorus',.5,1,1,'Rock',true,true).amount).toBe(0);
  });
  it('only binds branded LED materials and reuses existing geometry and maps',()=>{
    const scene=new T.Scene(),texture=new T.Texture();
    texture.userData.venueShowGraphics={bandName:'Band'};
    const material=new T.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:'#ffffff'});
    const other=new T.MeshStandardMaterial({emissiveIntensity:.9});
    const geometry=new T.BoxGeometry();
    scene.add(new T.Mesh(geometry,material),new T.Mesh(geometry,other));
    const update=bindStageScreenMotion(scene);
    update(cue('chorus'),new T.Color('blue'),new T.Color('red'));
    expect(material.emissiveIntensity).toBeCloseTo(.65);
    expect(other.emissiveIntensity).toBe(.9);
    expect(material.map).toBe(texture);
    expect(material.emissiveMap).toBe(texture);
    expect(scene.children).toHaveLength(2);
    expect(material.customProgramCacheKey()).toContain('concert-screen-motion-v1');
    geometry.dispose();material.dispose();other.dispose();texture.dispose();
  });
});
