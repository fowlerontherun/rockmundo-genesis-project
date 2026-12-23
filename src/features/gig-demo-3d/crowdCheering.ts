import { ease } from './showMotion';

export type CheerMode=2|10|11;
/** Stable temperament determines whether a fan raises both arms or favours
 * one side. The packed mode budget still fits in four bits. */
export function cheerMode(personality:number):CheerMode{
  if(!Number.isFinite(personality))return 2;
  const p=Math.max(0,Math.min(1,personality));
  return p<.36?10:p<.68?11:2;
}

/** Use the original idle vertex side, not its raised position. Keep the
 * centre of the torso unaffected and feather the shoulder transition. */
export function cheerSideMask(x:number,mode:number){
  if(mode!==10&&mode!==11)return 1;
  if(!Number.isFinite(x))return 0;
  return ease(((mode===10?x:-x)-.09)/.15);
}
export const CROWD_CHEER_GLSL=`
float cheerSideMask(float x,float mode){
  if(mode<9.5||mode>11.5)return 1.;
  return smoothstep(.09,.24,mode<10.5?x:-x);
}
`;
