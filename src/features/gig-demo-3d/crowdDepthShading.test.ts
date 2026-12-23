import {describe,expect,it,vi} from 'vitest';
import * as T from 'three';
import {bindCrowdDepthShading,crowdDepthShade} from './crowdDepthShading';

describe('night concert crowd depth',()=>{
  it('darkens lower bodies and deeper rows without blacking out faces',()=>{
    const near=crowdDepthShade(.1,0,1,0,.5);
    const far=crowdDepthShade(.1,1,1,0,.5);
    const face=crowdDepthShade(1.7,1,1,0,.5);
    expect(far).toBeLessThan(near);
    expect(face).toBeGreaterThan(far);
    expect(face).toBeGreaterThan(.85);
    expect(crowdDepthShade(.1,1,1,0,1)).toBeCloseTo(.64);
    expect(crowdDepthShade(.1,1,0,0,1)).toBe(1);
    expect(crowdDepthShade(.1,1,1,1,1)).toBeGreaterThan(far);
    expect(crowdDepthShade(NaN,1,1,0,1)).toBe(1);
  });
  it('composes with existing pose and phone shaders, sharing live uniforms',()=>{
    const material=new T.MeshStandardMaterial();
    const original=vi.fn();
    material.onBeforeCompile=original;
    material.customProgramCacheKey=()=> 'existing-articulation';
    const update=bindCrowdDepthShading([material,material],40);
    const shader={uniforms:{},vertexShader:'void main(){ #include <project_vertex> }',fragmentShader:'void main(){ #include <lights_fragment_end> }'};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(original).toHaveBeenCalledTimes(1);
    expect(shader.vertexShader).toContain('instanceMatrix[3].z');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectDiffuse');
    expect(shader.fragmentShader).not.toContain('totalEmissiveRadiance');
    expect(material.customProgramCacheKey()).toBe('existing-articulation-crowd-depth-v1');
    update(.8,.4);
    expect(shader.uniforms).toMatchObject({crowdShadeDepth:{value:40},crowdShadeOccupancy:{value:.8},crowdShadeHouse:{value:.4}});
    update(NaN,2);
    expect(shader.uniforms).toMatchObject({crowdShadeOccupancy:{value:0},crowdShadeHouse:{value:1}});
    material.dispose();
  });
});
