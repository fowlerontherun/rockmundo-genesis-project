import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {instrumentFinish,equipmentBump} from './instrumentSurfaceDetail';

describe('concert instrument surface detail',()=>{
  it('preserves a gloss finish while making satin and worn finishes less reflective',()=>{
    const gloss=instrumentFinish('finish-gloss'),satin=instrumentFinish('finish-satin'),worn=instrumentFinish('finish-worn'),natural=instrumentFinish('finish-natural');
    expect(gloss.roughness).toBeLessThan(satin.roughness);
    expect(satin.roughness).toBeLessThan(worn.roughness);
    expect(gloss.clearcoat).toBeGreaterThan(natural.clearcoat);
    expect(natural.clearcoat).toBeGreaterThan(worn.clearcoat);
    expect(worn.clearcoatRoughness).toBeGreaterThan(gloss.clearcoatRoughness);
  });
  it('creates small deterministic linear-data bump maps for cabinet and cymbal surfaces',()=>{
    const cabinet=equipmentBump('cabinet'),duplicate=equipmentBump('cabinet'),cymbal=equipmentBump('cymbal');
    expect(cabinet.image.width).toBe(128);
    expect(cabinet.image.height).toBe(128);
    expect(cabinet.image.data).toEqual(duplicate.image.data);
    expect(cabinet.image.data).not.toEqual(cymbal.image.data);
    expect(cabinet.colorSpace).toBe(T.NoColorSpace);
    expect(cabinet.wrapS).toBe(T.RepeatWrapping);
    expect(cymbal.wrapS).toBe(T.ClampToEdgeWrapping);
    expect(cabinet.generateMipmaps).toBe(true);
    for(const texture of [cabinet,duplicate,cymbal])texture.dispose();
  });
});
