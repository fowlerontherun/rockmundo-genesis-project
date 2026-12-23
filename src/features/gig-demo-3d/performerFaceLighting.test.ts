import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {performerSurface,performerReflection} from './performerFaceLighting';

describe('concert performer face lighting',()=>{
  it('recognizes tagged eye surfaces without confusing white clothing or brown accessories',()=>{
    const material=new T.MeshStandardMaterial();
    for(const name of ['White','Brown','Eyebrow','Eyelash','Metal_Earring','WhiteShirt']){
      material.name=name;
      expect(performerSurface(material,'avatar-body')).toBeNull();
    }
    material.name='Brown';material.userData.avatarSurface='eye';
    expect(performerSurface(material,'avatar-head')).toBe('eye');
    material.userData={};material.name='Skin_ExposedLegs';
    expect(performerSurface(material,'avatar-body')).toBe('skin');
    material.name='Hair';expect(performerSurface(material,'avatar-hairstyle')).toBe('hair');
    material.name='Iris';expect(performerSurface(material,'avatar-head')).toBe('eye');
    material.dispose();
  });
  it('recognizes only transparent physical cornea surfaces in the optical overlay',()=>{
    const material=new T.MeshPhysicalMaterial({transparent:true});
    expect(performerSurface(material,'avatar-head-cornea')).toBe('cornea');
    expect(performerSurface(material,'avatar-jacket')).toBeNull();
    material.transparent=false;
    expect(performerSurface(material,'avatar-head-cornea')).toBeNull();
    material.dispose();
  });
  it('keeps face and hair reflections below half the original environment except the cornea',()=>{
    expect(performerReflection('skin',.28)).toBeCloseTo(.37);
    expect(performerReflection('hair',.28)).toBeCloseTo(.35);
    expect(performerReflection('eye',.28)).toBeCloseTo(.43);
    expect(performerReflection('cornea',.28)).toBeCloseTo(.52);
    for(const surface of ['skin','hair','eye','cornea'] as const){
      expect(performerReflection(surface,0)).toBeLessThanOrEqual(.24);
      expect(performerReflection(surface,1)).toBe(1);
      expect(Number.isFinite(performerReflection(surface,NaN))).toBe(true);
    }
  });
});
