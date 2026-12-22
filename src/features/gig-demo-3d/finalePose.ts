/** Presentation only; progress is supplied by the replay clock. */
export function finaleBowPitch(progress: number, reduced: boolean, stationary: boolean): number {
  if (reduced || stationary || !Number.isFinite(progress)) return 0;
  const t = Math.max(0, Math.min(1, (progress - .25) / .65));
  return .28 * Math.sin(Math.PI * t) ** 2;
}
export function stageTravelYaw(dx: number, dz: number, television: boolean, previousYaw: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || dx * dx + dz * dz <= .000001) return previousYaw;
  const yaw = Math.atan2(dx, dz);
  return television ? Math.max(-.72, Math.min(.72, yaw)) : yaw;
}

/** Turn into travel and back toward the audience from absolute walk progress. */
export function approachTravelYaw(dx: number, dz: number, progress: number): number {
  if (![dx,dz,progress].every(Number.isFinite)) return 0;
  const ease = (v: number) => { const t = Math.max(0, Math.min(1,v)); return t*t*(3-2*t); };
  return stageTravelYaw(dx,dz,false,0) * ease(progress/.22) * ease((1-progress)/.22);
}


const smooth=(v:number)=>{const u=Math.max(0,Math.min(1,v));return u*u*(3-2*u);};
const window=(p:number,a:number,b:number,fade:number)=>smooth((p-a)/fade)*(1-smooth((p-b+fade)/fade));

/** One shared ceremony clock: greet, bow together, recover, final salute.
 * The fixed-instrument pose is intentionally shallower than a standing bow. */
export function finaleAcknowledgement(progress:number,role:string,stationary:boolean,reduced:boolean){
  if(reduced||!Number.isFinite(progress))return {bow:0,nod:0,wave:0,stickRaise:0};
  const bow=window(progress,.28,.76,.17);
  const greet=window(progress,.02,.26,.07),farewell=window(progress,.77,.99,.07);
  return {bow:bow*(stationary ? .085 : role==='vocals' ? .34 : .22),nod:bow*.095,
    wave:role==='vocals'&&!stationary?Math.max(greet,farewell):0,
    stickRaise:role==='drums'?Math.max(greet*.75,farewell):0};
}

/** Warm band-wide keys for the ceremony, followed by the recorded exit fade.
 * The main replay still controls the duration and crowd retention. */
export function finalePresentation(progress:number,reduced:boolean){
  const p=Number.isFinite(progress)?Math.max(0,Math.min(1,progress)):0;
  return {warmth:reduced?0:window(p,0,1,.18),wide:reduced||p>=.24&&p<=.79};
}
