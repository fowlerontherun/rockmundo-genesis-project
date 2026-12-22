import { stageJump, type PerformanceAccent } from './performanceAccents';
import { ease } from './showMotion';

/** Reserve one whole excursion cycle occasionally. The shared cue is near the
 * end, when independent routes would normally be returning home. */
export function ensembleCueClock(cycle:number,localSeconds:number,cycleSeconds:number,songOrdinal:number) {
  const reserved=cycleSeconds>=8 && (cycle+songOrdinal)%4===3;
  const elapsed=localSeconds-(cycleSeconds-2.1);
  return {reserved,elapsed:reserved&&elapsed>=0&&elapsed<=1.15?elapsed:undefined};
}
export function ensembleJump(elapsed:number,phase:number,role:string,energy:number,progress:number,genre:string|null|undefined,enabled:boolean):PerformanceAccent|null {
  if(!enabled||!['vocals','guitar','bass'].includes(role)||![elapsed,phase,energy,progress].every(Number.isFinite)||/jazz|folk|acoustic|classical/i.test(genre??'')) return null;
  const strength=ease((energy-.55)/.25)*ease(progress/.14)*(1-ease((progress-.84)/.16));
  if(strength<=0) return null;
  const offset=.075*(.5+.5*Math.sin(phase*2.13));
  const height=role==='vocals' ? .25:role==='bass' ? .13:.21;
  const jump=stageJump(elapsed-offset,height);
  return {crouch:jump.crouch*strength,lift:jump.lift*strength,tuck:jump.tuck*strength,pitch:jump.pitch*strength,roll:0};
}

/** Stable cosmetic palette selection, independent of animation frame or
 * wall clock. Palette remains unchanged throughout a song. */
const palettes=[
  ['#174d9e','#d94578'], ['#9b241c','#e6a544'], ['#5835ad','#2698a5'],
  ['#1b6282','#d6aa75'], ['#9a3b82','#454ab4'], ['#276b65','#cb582e'],
] as const;
export function songLightPalette(key:string,genre:string|null|undefined,section:string,progress:number,reduced:boolean) {
  if(!key||!Number.isFinite(progress)||reduced) return null;
  let hash=2166136261;
  for(const char of key) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  const colors=palettes[(hash>>>0)%palettes.length];
  const quiet=/jazz|folk|acoustic|classical/i.test(genre??'');
  const weight=section==='chorus' ? .68:section==='solo' ? .44:section==='breakdown' ? .52:section==='verse' ? .30:section==='intro' ? .28:section==='outro' ? .63:0;
  return {left:colors[0],right:colors[1],mix:weight*(quiet ? .25:1)*ease(progress/.16)*(1-ease((progress-.86)/.14))};
}

/** Broad, smooth accent around the collective takeoff, never a strobe. */
export function ensembleLightLift(elapsed:number|undefined,reduced:boolean) {
  if(reduced||elapsed===undefined||!Number.isFinite(elapsed)) return 0;
  return ease(elapsed/.28)*(1-ease((elapsed-.54)/.61));
}
