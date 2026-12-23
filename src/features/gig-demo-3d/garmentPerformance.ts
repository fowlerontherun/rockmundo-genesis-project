import { ease } from './showMotion';
import type { SecondaryMotion } from './secondaryMotion';

const clamp=(v:number)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export function sleeveCreases(bend:number,raise:number):[number,number]{
  const b=clamp(bend),r=clamp(raise);
  // Elbow and shoulder morphs can overlap. Keep a combined budget of 1.45,
  // retaining most of the elbow clearance while reducing excessive bulging.
  const excess=Math.max(0,b+r-1.45);
  return [b-excess*.35,r-excess*.65];
}

/** Outward-only motion using authored hem morphs. Blend from the existing
 * gentle fabric motion to the analytic movement envelope; never stack both. */
export function performanceHem(base:number,motion:SecondaryMotion,speed:number|undefined,reduced:boolean){
  if(reduced)return 0;
  const run=ease(((Number.isFinite(speed)?speed!:0)-1.35)/.85);
  const target=clamp(motion.hem*(.72+.24*run));
  return clamp(clamp(base)*(1-clamp(motion.blend))+target*clamp(motion.blend));
}

/** Preserve authored fabric maps and dyes. Only highly reflective garment
 * finishes receive an extra, restrained environment contribution. */
export function fabricReflection(roughness:number,clearcoat:number,ambient:number){
  const base=clamp(ambient);
  const gloss=ease((.48-clamp(roughness))/.32)*ease(clamp(clearcoat)/.65);
  return Math.min(1,base+Math.min(.14,1-base)*gloss);
}
