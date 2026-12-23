import { ease } from './showMotion';

export type WindHand='L'|'R';
const VALVES=[0,1,3,2,5,4,6,0] as const;
const KEYS=[0x1f,0x3f,0x7f,0x1b,0x0f,0x07,0x03,0x01] as const;
const pistonIds=new Set(['trumpet','cornet','flugelhorn','tuba','euphonium','sousaphone']);
export function windControlKind(id:string,family:string|undefined|null){
  if(pistonIds.has(id))return 'valve';
  if(family==='flute'||family==='reed')return 'key';
  return null;
}
/** Short eased pauses between illustrative phrases; the mouthpiece stays put. */
export function windBreath(seconds:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const local=t%8;
  return ease((local-6.6)/.3)*(1-ease((local-7.55)/.45));
}
export function windControl(seconds:number,energy:number,kind:'valve'|'key',index:number){
  if(!Number.isFinite(index)||index<0||index>=(kind==='valve'?3:8)||!Number.isFinite(energy)||energy<=0)return 0;
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const clock=t*3,step=Math.floor(clock),fraction=clock-step;
  const pattern=kind==='valve'?VALVES:KEYS;
  const before=(pattern[(step+7)%8]>>index)&1;
  const after=(pattern[step%8]>>index)&1;
  return (before+(after-before)*ease(fraction/.24))*(1-windBreath(t))*Math.min(1,energy);
}
/** Transverse flutes put the farther hand on the positive-X side of the rig.
 * Vertical reeds use the left hand above the right; piston valves use right. */
export function windFingerIndex(kind:'valve'|'key',family:string|undefined|null,side:WindHand,digit:number){
  if(digit<0||digit>3)return -1;
  if(kind==='valve')return side==='R'&&digit<3?digit:-1;
  return (family==='flute'?(side==='L'?4:0):(side==='L'?0:4))+digit;
}

/** Shared slide extension for both the moving tube and the right wrist. */
export function windSlide(seconds:number,energy:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const e=Number.isFinite(energy)?Math.max(0,Math.min(1,energy)):0;
  const positions=[0,.035,.07,.115,.07,.035,.14,.07] as const;
  const clock=t*2,step=Math.floor(clock)%positions.length;
  const previous=positions[(step+positions.length-1)%positions.length];
  return (previous+(positions[step]-previous)*ease((clock%1)/.65))*e*(1-windBreath(t));
}
