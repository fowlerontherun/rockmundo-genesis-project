import { ease } from './showMotion';

export type GuitarTechnique = { neckOffset:number; lateral:number; bend:number; stringIndex:number; hammer:number; pull:number; vibrato:number };
const neutral:GuitarTechnique={neckOffset:0,lateral:0,bend:0,stringIndex:5,hammer:0,pull:0,vibrato:0};
const window=(t:number,a:number,b:number,fade:number)=>ease((t-a)/fade)*(1-ease((t-b+fade)/fade));

/** Visual solo phrases on the same normalized musical clock as strumming.
 * These are procedural gestures, not note transcription or sound synthesis. */
export function guitarTechnique(rhythm:number,phase:number,energy:number,progress:number,enabled:boolean):GuitarTechnique {
  if(!enabled||![rhythm,phase,energy,progress].every(Number.isFinite))return neutral;
  const amount=ease((energy-.35)/.45)*ease(progress/.13)*(1-ease((progress-.86)/.14));
  const clock=((rhythm+phase*.17)%8+8)%8;
  const slide=window(clock,.35,2.05,.45);
  const bendHold=window(clock,2.35,4.25,.45);
  const legato=window(clock,4.5,6.35,.2);
  const pulse=(.5-.5*Math.cos(clock*Math.PI*8));
  const vibrato=window(clock,3,4.1,.18)*(.5+.5*Math.sin(clock*Math.PI*12));
  const bend=(bendHold*.012+vibrato*.003)*amount;
  return {neckOffset:(slide*.068-bendHold*.028)*amount,lateral:-bend*.8,bend,stringIndex:5,
    hammer:legato*pulse*amount,pull:legato*(1-pulse)*amount,vibrato:vibrato*amount};
}

/** A fixed-end string deflection peaking at the current fretting position.
 * Position is normalized from bridge (0) to nut (1). */
export function frettedStringDeflection(u:number,fretU:number,bend:number) {
  if(![u,fretU,bend].every(Number.isFinite))return 0;
  const x=Math.max(0,Math.min(1,u)),fret=Math.max(.08,Math.min(.92,fretU));
  return -Math.max(0,Math.min(.018,bend))*(x<=fret?x/fret:(1-x)/(1-fret));
}
