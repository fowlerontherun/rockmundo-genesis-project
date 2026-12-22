import {ease} from './showMotion';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export type StickFlourish={weight:number;lift:number;angle:number;side:'L'|'R'};
/** An anchored wrist flourish rather than a thrown stick. Only one hand
 * leaves its regular pattern, and returns before the next fill. */
export function stickFlourish(rhythm:number,phase:number,section:string,progress:number,energy:number,enabled:boolean):StickFlourish|null{
  if(!enabled||![rhythm,phase,progress,energy].every(Number.isFinite)||!['breakdown','chorus','outro'].includes(section))return null;
  const time=Math.max(0,rhythm)+Math.abs(phase*.31);
  const phrase=Math.floor(time/16),clock=time%16;
  const u=(clock-3.2)/1.05;
  if(u<=0||u>=1)return null;
  const weight=ease(u/.2)*(1-ease((u-.8)/.2))*ease((energy-.55)/.25)*ease(progress/.12)*(1-ease((progress-.86)/.14));
  if(weight<=0)return null;
  // Sweep from a forward-pointing stick through an elevated arc and back.
  return {weight,lift:.14*weight,angle:Math.sin(Math.PI*u)*1.12*weight,side:phrase%2===0?'L':'R'};
}

export type VocalPhrase={singing:number;opening:number;breath:number;width:number};
export type VocalExpression=VocalPhrase&{chest:number;head:number;micDistance:number};
/** Keep existing harmony/breath timing. Shape louder sustained vowels and
 * breath preparation by song section, without claiming phoneme alignment. */
export function expressiveVocal(phrase:VocalPhrase,rhythm:number,phase:number,section:string,progress:number,energy:number,enabled:boolean):VocalExpression{
  const neutral={...phrase,chest:0,head:0,micDistance:0};
  if(!enabled||![rhythm,phase,progress,energy].every(Number.isFinite))return neutral;
  const edge=ease(progress/.14)*(1-ease((progress-.84)/.16));
  const power=clamp(energy)*edge;
  const strong=section==='chorus'||section==='outro';
  const quiet=section==='breakdown';
  const singing=clamp(phrase.singing);
  const hold=strong?ease((Math.sin(rhythm*Math.PI*.5+phase)+1)/2)*power:0;
  const opening=clamp(phrase.opening*(1+(strong ? .28:quiet?-.25:0)*power)+hold*phrase.opening*.16);
  const breath=clamp(phrase.breath);
  return {...phrase,opening,width:Math.max(.65,Math.min(1.2,phrase.width-hold*.10)),
    chest:breath*power*.028,head:singing*power*(strong?-.055:quiet ? .018:-.012),
    micDistance:strong?opening*power*.042:0};
}
