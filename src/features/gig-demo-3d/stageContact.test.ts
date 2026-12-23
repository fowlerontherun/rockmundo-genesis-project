import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {resolveVenueProfile} from './venueProfile';
import {footContact,stageFloorFinish,buildStageContact,MAX_CONTACT_FEET} from './stageContact';

describe('stage floor contact',()=>{
  const p=resolveVenueProfile({type:'live_house'});
  it('follows a foot on the deck and fades with lift',()=>{
    const planted=footContact(p,0,p.stageHeight+.05,-2)!;
    const raised=footContact(p,0,p.stageHeight+.3,-2)!;
    expect(planted.y).toBeCloseTo(p.stageHeight+.008);
    expect(planted.opacity).toBeGreaterThan(raised.opacity);
    expect(raised.radius).toBeGreaterThan(planted.radius);
    expect(footContact(p,0,p.stageHeight+.7,-2)).toBeNull();
    expect(footContact(p,0,p.stageHeight-.2,-2)).toBeNull();
    expect(footContact(p,p.stageWidth/2,p.stageHeight,-2)).toBeNull();
    expect(footContact(p,0,p.stageHeight,.65)).toBeNull();
  });
  it('retains distinct matte floor finishes without excessive metalness or reflection',()=>{
    expect(stageFloorFinish('metal').metalness).toBeGreaterThan(stageFloorFinish('timber').metalness);
    for(const kind of ['timber','metal','concrete','rubber']){
      const finish=stageFloorFinish(kind);
      expect(finish.roughness).toBeGreaterThanOrEqual(.67);
      expect(finish.reflection).toBeLessThanOrEqual(.44);
      expect(finish.bump).toBeGreaterThan(0);
    }
  });
  it('reuses one bounded instance batch and hides it when disabled',()=>{
    const scene=new T.Scene(),update=buildStageContact(scene,p);
    const mesh=scene.children[0] as T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>;
    const feet=Array.from({length:MAX_CONTACT_FEET+3},()=>new T.Vector3(0,p.stageHeight,-2));
    update(feet,true,.5);
    expect(mesh.count).toBe(MAX_CONTACT_FEET);
    expect(mesh.material.uniforms.house.value).toBe(.5);
    expect(scene.children).toHaveLength(1);
    update([],true,0);
    expect(mesh.count).toBe(0);
    update(feet,false,0);
    expect(mesh.visible).toBe(false);
    expect(mesh.count).toBe(0);
    mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
  });
});
