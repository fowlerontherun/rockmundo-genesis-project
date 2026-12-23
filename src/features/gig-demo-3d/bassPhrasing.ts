import { ease } from './showMotion';

const PATTERN=[1,0,.72,0,.9,0,.62,0,1,0,.78,0,.88,.55,.72,0] as const;
const NOTES_PER_PHRASE=9;

/** Same note clock for right-hand plucks and rendered strings. Alternate
 * fingers on actual sounded notes, not silent subdivisions. */
export function bassPluckCue(seconds:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const clock=t*4,step=Math.floor(clock)%16,phrase=Math.floor(clock/16),fraction=clock%1;
  const accent=PATTERN[step]*(phrase%4===3&&step>=12?1.12:1);
  const note=phrase*NOTES_PER_PHRASE+PATTERN.slice(0,step).filter(v=>v>0).length;
  const finger=note%2===0?'Index':'Middle';
  const pulse=Math.sin(fraction*Math.PI);
  const pluck=accent*ease(fraction/.28)*(1-ease((fraction-.28)/.72));
  return {step,fraction,accent,pulse,direction:finger==='Index'?1:-1,finger,pluck,stringIndex:Math.floor(step/2)%4};
}
