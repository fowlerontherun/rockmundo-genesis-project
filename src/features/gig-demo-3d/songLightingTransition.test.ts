import {describe,expect,it} from 'vitest';
import {songLightingBridge,songBridgeLighting} from './songLightingTransition';

describe('cinematic song lighting bridge',()=>{
  it('fades the outgoing song into a stable bridge and restores the next song',()=>{
    expect(songLightingBridge(8000,0,10000,false,12000,true)).toBe(0);
    expect(songLightingBridge(9300,0,10000,false,12000,true)).toBeCloseTo(.5);
    expect(songLightingBridge(10000,0,10000,false,12000,true)).toBe(1);
    expect(songLightingBridge(11999,0,10000,false,12000,true)).toBe(1);
    expect(songLightingBridge(12000,12000,22000,true,undefined,true)).toBe(1);
    expect(songLightingBridge(13100,12000,22000,true,undefined,true)).toBeCloseTo(.5);
    expect(songLightingBridge(14200,12000,22000,true,undefined,true)).toBe(0);
  });
  it('supports consecutive songs and short or overlapping events without invalid values',()=>{
    expect(songLightingBridge(9999,0,11000,false,10000,true)).toBeGreaterThan(.99);
    expect(songLightingBridge(10000,10000,11000,true,undefined,true)).toBe(1);
    expect(songLightingBridge(10500,10000,11000,true,undefined,true)).toBe(0);
    expect(songLightingBridge(5,0,0,false,20,true)).toBe(0);
    expect(songLightingBridge(5,0,Infinity,false,20,true)).toBe(0);
    expect(songLightingBridge(5,0,10,false,0,true)).toBe(0);
  });
  it('preserves first-song entrance, final-song ending and reduced motion',()=>{
    expect(songLightingBridge(0,0,10000,false,12000,true)).toBe(0);
    expect(songLightingBridge(10000,0,10000,false,undefined,true)).toBe(0);
    expect(songLightingBridge(10000,0,10000,false,12000,false)).toBe(0);
    expect(songBridgeLighting(1,false)).toEqual(songBridgeLighting(0,true));
    const full=songBridgeLighting(1,true);
    expect(full.level).toBe(.68);
    expect(full.front).toBeLessThan(1);
    expect(full.rim).toBeLessThan(1.1);
    expect(full.beam).toBeLessThan(1);
    expect(songBridgeLighting(NaN,true).blend).toBe(0);
  });
});
