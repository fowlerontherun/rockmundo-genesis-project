const clamp=(v:number)=>Math.max(0,Math.min(1,v));
/** Slow exposure variation, not strobing. Stable identities and absolute time
 * preserve the same arrangement when replaying or seeking a gig. */
export function phoneLight(seconds:number,identity:number,visibility:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const p=Number.isFinite(identity)?clamp(identity):.5;
  const visible=Number.isFinite(visibility)?clamp(visibility):0;
  const brightness=(.38+.48*p)*(.90+.10*Math.sin(t*(.65+.42*p)+p*17))*visible;
  return {brightness,warmth:.2+.65*p};
}
export const PHONE_LIGHT_GLSL=`
float phoneBrightness(float seconds,float identity,float visibility){
  float p=clamp(identity,0.,1.);
  return (.38+.48*p)*(.90+.10*sin(seconds*(.65+.42*p)+p*17.))*clamp(visibility,0.,1.);
}
`;
