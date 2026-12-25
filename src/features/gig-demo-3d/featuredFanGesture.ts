import { ease } from './showMotion';

export function featuredFanGesture(focus:number,personality:number,seconds:number,enabled:boolean){
  if(!enabled||![focus,personality,seconds].every(Number.isFinite))return null;
  const p=Math.max(0,Math.min(1,personality));
  // Keep the most reserved fans watching instead of making every fan gesture.
  const enthusiasm=ease((p-.25)/.4);
  const local=(Math.max(0,seconds)+p*19)%6.4;
  const envelope=ease((local-.6)/.45)*(1-ease((local-1.85)/.65));
  const weight=ease((focus-.12)/.55)*enthusiasm*envelope;
  if(weight<=.001)return null;
  const mode=p<.61?12:13;
  return {mode,weight};
}

/** Reuse a forward-reaching clap pose and the raised arm, feathering only
 * the selected arm. This is an acknowledgement, not an articulated index finger. */
export function featuredArmMask(x:number,mode:number){
  return ease(((mode===12?x:-x)-.09)/.15);
}
export const FEATURED_FAN_GLSL=`
float featuredArmMask(float x,float mode){
  return smoothstep(.09,.24,mode<12.5?x:-x);
}
`;
