import * as T from 'three';
import type { PerformanceSection } from './liveTypes';
import { ease } from './showMotion';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function screenSongSeed(key:string){
  let hash=2166136261;
  for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);
  return (hash>>>0)/4294967295;
}
export function stageScreenCue(key:string,seconds:number,section:PerformanceSection|undefined,progress:number,energy:number,light:number,genre:string|null|undefined,enabled:boolean,finale=false){
  const seed=screenSongSeed(key);
  const pattern=/metal|punk|hardcore/i.test(genre??'')?0:/pop|electronic|dance|house/i.test(genre??'')?1:/folk|acoustic|jazz|classical/i.test(genre??'')?2:Math.floor(seed*3)%3;
  const power=section==='chorus'?1:section==='solo' ? .8:section==='intro' ? .65:section==='breakdown' ? .35:section==='outro' ? .6:section==='verse' ? .48:0;
  const finite=[seconds,progress,energy,light].every(Number.isFinite);
  const amount=enabled&&finite&&!finale?power*ease(progress/.15)*(1-ease((progress-.85)/.15))*clamp(energy)*clamp(light):0;
  return {time:enabled&&finite?Math.max(0,seconds):0,seed,pattern,amount,emissive:.42+.23*amount};
}

/** Reuse the existing LED map, geometry and material. Animate only its
 * darker background pixels so names, venue text and logos remain readable. */
export function bindStageScreenMotion(scene:T.Scene){
  const materials=new Set<T.MeshStandardMaterial>();
  scene.traverse(object=>{
    if(!(object instanceof T.Mesh)||Array.isArray(object.material)||!(object.material instanceof T.MeshStandardMaterial))return;
    const material=object.material;
    if(!material.map?.userData.venueShowGraphics||material.map!==material.emissiveMap)return;
    materials.add(material);
  });
  const motion={value:new T.Vector4(0,0,0,0)};
  const left={value:new T.Color('#45657c')},right={value:new T.Color('#76506c')};
  materials.forEach(material=>{
    const original=material.onBeforeCompile;
    const cacheKey=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>cacheKey+'-concert-screen-motion-v1';
    material.onBeforeCompile=(shader,renderer)=>{
      original.call(material,shader,renderer);
      shader.uniforms.concertScreenMotion=motion;
      shader.uniforms.concertScreenLeft=left;
      shader.uniforms.concertScreenRight=right;
      shader.fragmentShader=`
uniform vec4 concertScreenMotion;
uniform vec3 concertScreenLeft;
uniform vec3 concertScreenRight;
vec3 concertScreenGraphic(vec2 uv,vec3 artwork){
  float t=concertScreenMotion.x,seed=concertScreenMotion.y,mode=concertScreenMotion.z,amount=concertScreenMotion.w;
  float phase=seed*6.2831853;
  float diagonal=.5+.5*sin(uv.x*15.+uv.y*8.-t*.75+phase);
  float rings=.5+.5*sin(length((uv-.5)*vec2(1.5,1.))*26.-t*.9+phase);
  float ribbon=.5+.5*sin(uv.x*9.+sin(uv.y*5.+t*.35)*1.6-t*.4+phase);
  float pattern=mode<.5?diagonal:mode<1.5?rings:ribbon;
  float luminance=dot(artwork,vec3(.2126,.7152,.0722));
  float protect=1.-smoothstep(.045,.20,luminance);
  vec3 tint=mix(concertScreenLeft,concertScreenRight,smoothstep(.1,.9,uv.x));
  return artwork+tint*(.035+.11*pattern)*protect*amount;
}
`+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
#ifdef USE_EMISSIVEMAP
  totalEmissiveRadiance=concertScreenGraphic(vEmissiveMapUv,totalEmissiveRadiance);
#endif
`);
    };
    material.needsUpdate=true;
  });
  return (cue:ReturnType<typeof stageScreenCue>,a:T.Color,b:T.Color)=>{
    motion.value.set(cue.time,cue.seed,cue.pattern,cue.amount);
    left.value.copy(a);right.value.copy(b);
    materials.forEach(material=>{material.emissiveIntensity=cue.emissive;});
  };
}
