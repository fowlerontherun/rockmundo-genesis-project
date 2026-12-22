import { ease } from './showMotion';

/** Slow descent, sustained low solo and recovery. Only a featured portable
 * electric guitar uses the pose; larger acoustic bodies need separate rigging. */
export function soloKneelAmount(section:string,progress:number,energy:number,genre:string|null|undefined,enabled:boolean){
  if(!enabled||section!=='solo'||![progress,energy].every(Number.isFinite)||/jazz|folk|acoustic|classical/i.test(genre??'')) return 0;
  return ease((progress-.16)/.24)*(1-ease((progress-.68)/.25))*ease((energy-.48)/.25);
}

/** Calculate the rear leg's target using measured imported rig lengths.
 * Distances are in avatar-local metres, rather than assuming a fixed height. */
export function kneelGeometry(hipY:number,thigh:number,shin:number){
  if(![hipY,thigh,shin].every(Number.isFinite)||thigh<.15||shin<.15) return null;
  const kneeY=.105,ankleY=.065;
  const kneeForward=Math.min(.12,thigh*.28);
  const hipHeight=kneeY+Math.sqrt(Math.max(0,thigh*thigh-kneeForward*kneeForward));
  const rearReach=Math.sqrt(Math.max(0,shin*shin-(kneeY-ankleY)**2));
  return {drop:Math.max(0,Math.min(.53,hipY-hipHeight)),kneeY,ankleY,kneeForward,rearReach};
}

/** Selective image-based reflection: retain a readable finish in dark rooms
 * while avoiding bright matte fabrics, floor surfaces and audience meshes. */
export function instrumentReflectionMultiplier(roughness:number,metalness:number,clearcoat:number,ambient:number){
  const gloss=ease((.65-roughness)/.45);
  const reflective=Math.max(gloss*ease(clearcoat),ease((metalness-.32)/.5)*(.45+.55*gloss));
  return Math.max(ambient,ambient+(Math.min(.62,ambient+.34)-ambient)*reflective);
}
