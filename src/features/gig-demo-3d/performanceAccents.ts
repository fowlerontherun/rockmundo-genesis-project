import { performanceStyle } from './genrePerformance';
/** Deterministic, presentation-only accents in stage metres and radians.
 * Keep the musical clock for groove, and the elapsed clock for ballistic motion. */
export type PerformanceAccent = { crouch: number; lift: number; tuck: number; pitch: number; roll: number };
const zero = (): PerformanceAccent => ({crouch:0,lift:0,tuck:0,pitch:0,roll:0});
const clamp = (x:number) => Math.max(0,Math.min(1,x));
const smooth = (x:number) => { const u=clamp(x); return u*u*(3-2*u); };

export function stageJump(elapsed: number, height: number): PerformanceAccent {
  if (!Number.isFinite(elapsed) || !Number.isFinite(height) || height <= 0 || elapsed < 0 || elapsed > .96) return zero();
  height = Math.min(.27,height);
  const flight = Math.sqrt(8*height/9.81);
  const takeoff = .23, land = takeoff+flight;
  if (elapsed < takeoff) {
    const crouch = .11*Math.sin(Math.PI*elapsed/takeoff)**2;
    return { ...zero(), crouch, pitch: crouch*1.1 };
  }
  if (elapsed < land) {
    const t=(elapsed-takeoff)/flight, arc=4*t*(1-t);
    return { ...zero(), lift: height*arc, tuck: .08*arc, pitch:.09*arc };
  }
  const u=clamp((elapsed-land)/(.96-land));
  const crouch=.105*Math.sin(Math.PI*u)**2;
  return { ...zero(), crouch, pitch: crouch };
}

/** Vary gestures by role and temperament, not a universal beat animation.
 * Full jumps occur only in high-energy sections, with staggered cue times. */
export function performanceAccent(seconds:number, rhythm:number, phase:number, energy:number, role:string, section:string, progress:number, genre:string|null|undefined, enabled:boolean, allowJump=true): PerformanceAccent {
  if (!enabled || ![seconds,rhythm,phase,energy,progress].every(Number.isFinite) || !['vocals','guitar','bass'].includes(role)) return zero();
  const style=performanceStyle(genre);
  const label=(genre??'').toLowerCase();
  const quiet=/jazz|acoustic|folk|classical/.test(label);
  const heavy=/metal|hardcore|punk|rock/.test(label);
  const sectionPower=section==='chorus'?1:section==='outro' ? .85:section==='solo' ? .8:section==='breakdown' ? .75:section==='verse' ? .45:0;
  const envelope=smooth(progress/.12)*(1-smooth((progress-.86)/.14));
  const strength=clamp(energy)*sectionPower*envelope*style.groove;
  const groovePhase=rhythm*Math.PI*(role==='bass'?4:role==='vocals'?2:4)+phase*.75;
  const pocket=.55+.45*Math.sin(seconds*.9+phase*2)**2;
  const knee=(.5-.5*Math.cos(groovePhase))**1.7;
  const crouch=(role==='bass' ? .065:.09)*strength*knee*pocket;
  const roll=Math.sin(rhythm*Math.PI*(role==='bass'?1:2)+phase)*.075*strength;
  const pitch=(role==='guitar' ? .14:.09)*strength*knee;
  const offset=((phase*1.71)%7+7)%7;
  const clock=((seconds+offset)%9+9)%9;
  const canJump=allowJump && style.jump && !quiet && (section==='chorus'||section==='outro') && role!=='bass';
  const jumpStrength=canJump?smooth((energy-.58)/.15)*smooth((progress-.08)/.14)*(1-smooth((progress-.76)/.18)):0;
  const jump=jumpStrength>0?stageJump(clock,(role==='vocals' ? .24 : .19)*(heavy?1:.8)):zero();
  // During a jump, use its crouch/landing rather than stacking another bounce.
  const weight=smooth(clock/.12)*(1-smooth((clock-.82)/.14))*jumpStrength;
  return { crouch: crouch*(1-weight)+jump.crouch*jumpStrength, lift:jump.lift*jumpStrength, tuck:jump.tuck*jumpStrength, pitch:pitch*(1-weight)+jump.pitch*jumpStrength, roll:roll*(1-weight) };
}

/** Pick/strum movement travels between opposite ends of the stroke, instead of
 * resetting to the middle after each note. The accent controls stroke width. */
export function continuousStringStroke(direction:number, accent:number, fraction:number, previousEnd:number, bass:boolean) {
  const end=accent>0?direction*Math.min(1,accent):previousEnd;
  const u=smooth(fraction/(bass ? .5:.72));
  return previousEnd+(end-previousEnd)*u;
}
