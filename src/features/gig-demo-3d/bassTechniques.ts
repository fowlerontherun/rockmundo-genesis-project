import { ease } from './showMotion';
import { bassPluckCue } from './bassPhrasing';

export type BassTechnique={neckOffset:number;hammer:number;pull:number;slap:number;pop:number};
const neutral=():BassTechnique=>({neckOffset:0,hammer:0,pull:0,slap:0,pop:0});
const window=(t:number,start:number,end:number,fade:number)=>ease((t-start)/fade)*(1-ease((t-end+fade)/fade));

/** Cosmetic phrases synchronized to the existing bass note clock. No changes
 * to the audio, musical score, player stats or equipment assignment. */
export function bassTechnique(seconds:number,energy:number,section:string|undefined,progress:number,genre:string|null|undefined,enabled:boolean):BassTechnique{
  if(!enabled||![seconds,energy,progress].every(Number.isFinite)||!['verse','chorus','solo','outro'].includes(section??''))return neutral();
  const strength=ease((energy-.42)/.4)*ease(progress/.15)*(1-ease((progress-.84)/.16));
  if(strength<=0)return neutral();
  const t=Math.max(0,seconds),local=t%16;
  const slide=window(local,1,3.25,.55);
  const returning=window(local,4,5.5,.4);
  const legato=window(local,6,8,.3);
  const note=bassPluckCue(t);
  const articulation=note.accent===0?Math.pow(Math.sin(note.fraction*Math.PI),2)*legato*strength:0;
  const slapGenre=/funk|soul|disco|r&b|fusion/i.test(genre??'');
  const slapWindow=slapGenre?window(local,10,14,.5):0;
  const strike=Math.min(1,note.pluck)*slapWindow*strength;
  return {
    neckOffset:(slide*.058-returning*.034)*strength,
    hammer:note.step%4===1?articulation:0,
    pull:note.step%4===3?articulation:0,
    slap:note.stringIndex<=1?strike:0,
    pop:note.stringIndex>1?strike:0,
  };
}
