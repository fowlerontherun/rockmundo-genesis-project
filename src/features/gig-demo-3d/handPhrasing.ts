import { ease } from './showMotion';

export type PlayingHand='L'|'R';
const clamp=(v:number)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
const fingers=[0,1,2,1,3,2,0,2] as const;
export function keyboardPhrase(seconds:number,side:PlayingHand,energy:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const e=clamp(energy),left=side==='L';
  const clock=t*(left?4:3)+(left?0:.5);
  const step=Math.floor(clock),local=clock-step;
  const finger=fingers[step%fingers.length];
  const press=ease(local/.16)*(1-ease((local-.58)/.42))*e;
  const centre=(left ? .24 : -.24)+Math.sin(t*(left ? .73 : 1.1)+(left?0:.6))*(left ? .11 : .13)*e;
  // The rendered wrist stays over the selected cluster of keys, rather than
  // jumping to a new position when the finger changes.
  const keyX=centre+(finger-1.5)*.035;
  return {centre,keyX,finger,press};
}
export function drumGripRebound(seconds:number,side:PlayingHand,energy:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const cycle=(t*2+(side==='L'?0:.5))%1;
  return ease(cycle/.24)*(1-ease((cycle-.24)/.76))*clamp(energy);
}
