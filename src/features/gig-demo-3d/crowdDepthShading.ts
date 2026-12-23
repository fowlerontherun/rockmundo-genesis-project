import * as T from 'three';
import { ease } from './showMotion';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));

/** Approximate occlusion from nearby bodies, strongest around the floor,
 * rather than adding physical shadow-casting lights for thousands of fans. */
export function crowdDepthShade(height:number,depth:number,occupancy:number,houseLight:number,identity:number){
  if(![height,depth,occupancy,houseLight,identity].every(Number.isFinite))return 1;
  const density=ease(clamp(occupancy));
  const lower=1-ease((height-.12)/1.48);
  const row=ease(clamp(depth));
  const variation=.9+.1*clamp(identity);
  const occlusion=(.24*lower+.12*row)*density*(1-.65*clamp(houseLight))*variation;
  return 1-occlusion;
}

export const CROWD_DEPTH_GLSL=`
float crowdDepthShade(float height,float depth,float occupancy,float houseLight,float identity){
  float density=smoothstep(0.,1.,clamp(occupancy,0.,1.));
  float lower=1.-smoothstep(.12,1.60,height);
  float row=smoothstep(0.,1.,clamp(depth,0.,1.));
  float variation=.9+.1*clamp(identity,0.,1.);
  return 1.-(.24*lower+.12*row)*density*(1.-.65*clamp(houseLight,0.,1.))*variation;
}
`;

/** Compose with the existing articulation/emissive shaders. Only indirect
 * light is attenuated, leaving real spotlight illumination and phone emission
 * intact. No new instance attributes, textures, lights or render passes. */
export function bindCrowdDepthShading(materials:Iterable<T.MeshStandardMaterial>,crowdDepth:number){
  const depth={value:Math.max(1,Number.isFinite(crowdDepth)?crowdDepth:1)};
  const occupancy={value:0},house={value:0};
  for(const material of new Set(materials)){
    const original=material.onBeforeCompile;
    const cacheKey=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>cacheKey+'-crowd-depth-v1';
    material.onBeforeCompile=(shader,renderer)=>{
      original.call(material,shader,renderer);
      shader.uniforms.crowdShadeDepth=depth;
      shader.uniforms.crowdShadeOccupancy=occupancy;
      shader.uniforms.crowdShadeHouse=house;
      shader.vertexShader=`uniform float crowdShadeDepth;
uniform float crowdShadeOccupancy;
uniform float crowdShadeHouse;
varying float vCrowdDepthShade;
${CROWD_DEPTH_GLSL}
`+shader.vertexShader;
      // At project_vertex, both crowd pose shaders have already resolved the
      // transformed vertex, and the original local height is still available.
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
#ifdef USE_INSTANCING
  float crowdShadeRow=(instanceMatrix[3].z-2.15)/crowdShadeDepth;
  float crowdShadeIdentity=fract(sin(instanceMatrix[3].x*12.9898+instanceMatrix[3].z*78.233)*43758.5453);
  vCrowdDepthShade=crowdDepthShade(position.y,crowdShadeRow,crowdShadeOccupancy,crowdShadeHouse,crowdShadeIdentity);
#else
  vCrowdDepthShade=1.;
#endif
#include <project_vertex>
`);
      shader.fragmentShader='varying float vCrowdDepthShade;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= vCrowdDepthShade;
reflectedLight.indirectSpecular *= mix(1.,vCrowdDepthShade,.65);
`);
    };
    material.needsUpdate=true;
  }
  return (density:number,houseLight:number)=>{
    occupancy.value=Number.isFinite(density)?clamp(density):0;
    house.value=Number.isFinite(houseLight)?clamp(houseLight):0;
  };
}
