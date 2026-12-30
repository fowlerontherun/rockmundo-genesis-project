// @vitest-environment node
import * as T from 'three';
import {describe,expect,it} from 'vitest';
import {createVenuePbrMaps,applyVenuePbr,venueEquipmentMaterial} from './venuePbr';
import {createStageDeckMaterial} from './venueProductionQuality';
import {resolveVenueProfile} from './venueProfile';

describe('venue PBR maps',()=>{
  it('encodes recessed seams, local roughness and metallic response in linear packed channels',()=>{
    const sample=(x:number)=>x===2?0:1;
    const maps=createVenuePbrMaps('test',8,[3,4],sample,1,true);
    const data=maps.orm.image.data as Uint8Array;
    expect(data[2*4]).toBeLessThan(data[0]);
    expect(data[2*4+1]).toBeGreaterThan(data[1]);
    expect(data[2*4+2]).toBeLessThan(data[2]);
    expect(maps.orm.colorSpace).toBe(T.NoColorSpace);
    expect(maps.orm.repeat.toArray()).toEqual([3,4]);
    const normals=maps.normal!.image.data as Uint8Array;
    expect(normals[4]).toBeGreaterThan(128);
    expect(normals[12]).toBeLessThan(128);
    expect(normals[2]).toBe(255);
    expect(maps.normal!.colorSpace).toBe(T.NoColorSpace);
    const repeat=createVenuePbrMaps('test',8,[3,4],sample,1,true);
    expect(repeat.orm.image.data).toEqual(data);
    expect(repeat.normal!.image.data).toEqual(normals);
    maps.orm.dispose();maps.normal!.dispose();repeat.orm.dispose();repeat.normal!.dispose();
  });
  it('preserves authored channels and shares the generated packed texture',()=>{
    const original=new T.Texture(),surface=new T.MeshStandardMaterial({normalMap:original,metalness:.7});
    const maps=createVenuePbrMaps('test',8,[1,1],()=>.5,1,true);
    applyVenuePbr(surface,maps);
    expect(surface.normalMap).toBe(original);
    expect(surface.roughnessMap).toBe(maps.orm);
    expect(surface.metalnessMap).toBe(maps.orm);
    expect(surface.aoMap).toBe(maps.orm);
    expect(surface.metalness).toBe(.7);
    surface.dispose();original.dispose();maps.orm.dispose();
  });
  it('distinguishes dielectric fabrics from metallic fixtures',()=>{
    const steel=venueEquipmentMaterial('steel','#58636e',.52,.78,'steel');
    const fabric=venueEquipmentMaterial('fabric','#64233a',.96,0,'fabric');
    expect(steel.metalness).toBeGreaterThan(0);
    expect(steel.metalnessMap).toBe(steel.roughnessMap);
    expect(fabric.metalness).toBe(0);
    expect(fabric.metalnessMap).toBeNull();
    expect(fabric.normalMap).toBeTruthy();
    for(const mat of [steel,fabric]){
      mat.normalMap?.dispose();mat.roughnessMap?.dispose();mat.dispose();
    }
  });
  it.each(['concert_hall','warehouse','stadium','dive_bar'])('preserves stage deck artwork and adds packed PBR data for %s',type=>{
    const wood=new T.MeshStandardMaterial();
    const surface=createStageDeckMaterial(resolveVenueProfile({type}),wood) as T.MeshStandardMaterial;
    expect(surface.map?.colorSpace).toBe(T.SRGBColorSpace);
    expect(surface.bumpMap?.colorSpace).toBe(T.NoColorSpace);
    expect(surface.roughnessMap).toBe(surface.aoMap);
    expect(surface.roughnessMap?.repeat.toArray()).toEqual(surface.map?.repeat.toArray());
    expect(surface.userData.venuePbr).toBe(true);
    if(type==='stadium')expect(surface.metalnessMap).toBe(surface.roughnessMap);
    for(const map of new Set([surface.map,surface.bumpMap,surface.roughnessMap]))map?.dispose();
    surface.dispose();wood.dispose();
  });
});
