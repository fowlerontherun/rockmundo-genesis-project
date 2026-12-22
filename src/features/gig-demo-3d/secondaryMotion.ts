import { ease } from './showMotion';
import type { StageTurn } from './stageLocomotion';
import type { PerformanceAccent } from './performanceAccents';
import type { StageFlourish } from './stageFlourish';

const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
export type SecondaryMotion = { hairSide:number; hairBack:number; hem:number; cord:number; necklace:number; blend:number };
const neutral:SecondaryMotion={hairSide:0,hairBack:0,hem:0,cord:0,necklace:0,blend:0};

/** Analytic lag and inertia approximations, never integration of render-frame
 * deltas. Existing authored morphs preserve anchored roots and seams. */
export function secondaryMotion(seconds:number,phase:number,speed:number|undefined,distance:number|undefined,turn:StageTurn|undefined,accent:PerformanceAccent|null,gesture:StageFlourish|null,kneel:number,enabled:boolean):SecondaryMotion {
  if(!enabled||![seconds,phase,kneel].every(Number.isFinite))return neutral;
  const velocity=Number.isFinite(speed)?Math.max(0,speed!):0;
  const stride=Number.isFinite(distance)?distance!/.78*Math.PI*2:0;
  const walking=ease(velocity/.65),run=ease((velocity-1.35)/.85);
  // Rotation-induced lag peaks during the middle of a turn and disappears
  // as the pivot settles. Direction matters for loose hair and cords.
  const p=turn&&Number.isFinite(turn.progress)?clamp(turn.progress):0;
  const angle=turn?turn.toYaw-turn.fromYaw:0;
  const turning=Number.isFinite(angle)?clamp(angle/Math.PI,-1,1)*4*p*(1-p):0;
  const jump=clamp((accent?.lift??0)/.22);
  const landing=clamp((accent?.crouch??0)/.11)*(1-jump);
  const nod=clamp((gesture?.head??0)/.32);
  const bend=clamp(kneel);
  const strideSwing=Math.sin(stride-.65);
  const slowWave=Math.sin(seconds*4.6+phase-.8);
  const blend=Math.max(walking,Math.abs(turning),jump,landing*.45,nod,bend);
  return {
    hairSide:clamp(strideSwing*walking*(.28+.34*run)-turning*.8+slowWave*nod*.48,-1,1),
    hairBack:clamp(walking*(.25+.50*run)+jump*.70-landing*.30+nod*slowWave*.26,-1,1),
    hem:clamp(walking*(.3+.35*run)+Math.abs(turning)*.55+jump*.60+bend*.7+landing*.18),
    cord:clamp(strideSwing*walking*.11-turning*.14+slowWave*(jump+nod)*.065,-.18,.18),
    necklace:clamp(strideSwing*walking*.50-turning*.65+slowWave*jump*.38,-.85,.85),
    blend:clamp(blend)
  };
}

/** A fixed total outward displacement prevents stacking two hem morphs
 * into extreme deformation. Never drive cloth inwards through the legs. */
export function blendHem(base:readonly [number,number],motion:SecondaryMotion,seconds:number,phase:number):[number,number]{
  const total=clamp(base[0]+base[1]+motion.hem*.35);
  const oldTotal=base[0]+base[1];
  const oldShare=oldTotal>0?base[0]/oldTotal:.5;
  const target=.5+.35*Math.sin(seconds*4.5+phase-.8);
  const share=oldShare+(target-oldShare)*motion.blend;
  return [total*share,total*(1-share)];
}
