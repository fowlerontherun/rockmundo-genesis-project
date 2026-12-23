import { smoothMotion } from './performanceMotion';

export type ExpressionCue={yaw:number;pitch:number;squint:number;smile:number;brow:number};
const neutral=():ExpressionCue=>({yaw:0,pitch:0,squint:0,smile:0,brow:0});
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const envelope=(t:number,start:number,end:number,fade:number)=>smoothMotion((t-start)/fade)*(1-smoothMotion((t-end+fade)/fade));

/** Head-based attention cues work even on rigs without dedicated eye bones.
 * A glance is a held, eased pose rather than perpetual sinusoidal scanning. */
export function performerExpression(seconds:number,phase:number,role:string,section:string,progress:number,energy:number,singing:number,genre:string|null|undefined,enabled:boolean):ExpressionCue{
  if(!enabled||![seconds,phase,progress,energy,singing].every(Number.isFinite))return neutral();
  const strength=clamp(energy)*smoothMotion(progress/.12)*(1-smoothMotion((progress-.84)/.16));
  if(strength<=0)return neutral();
  const clock=Math.max(0,seconds)+Math.abs(phase*.83);
  const cycle=Math.floor(clock/8),local=clock%8;
  const glance=envelope(local,1.15,3.65,.48)*strength;
  const side=cycle%2===0?-1:1;
  const strings=role==='guitar'||role==='bass',keys=role==='keyboard',drums=role==='drums';
  const intense=/metal|hardcore|punk/i.test(genre??'');
  const quiet=/acoustic|folk|jazz|classical/i.test(genre??'');
  const vocal=role==='vocals'||singing>.2;
  const concentrating=(strings||keys||drums)&&!vocal&&(section==='solo'||section==='breakdown'||cycle%3===2);
  const feeling=envelope(local,4.15,6.95,.55)*strength;
  const power=(section==='chorus'||section==='outro')?1:section==='solo'||section==='breakdown' ? .8 : .35;
  return {
    yaw:(concentrating?(strings?-.075:side*.045)*glance:side*(vocal ? .19 : .12)*glance)||0,
    pitch:(concentrating?(keys||drums ? .12 : .15)*glance:vocal?-.055*glance:0)||0,
    squint:clamp(feeling*power*(intense ? .45 : quiet ? .12 : .28)*(vocal?clamp(singing+.2):1)),
    smile:!intense&&!concentrating?feeling*(quiet ? .19 : .36)*power*(1-clamp(singing)*.6):0,
    brow:vocal?feeling*power*.28*clamp(singing):0,
  };
}

export type ExpressionMorph='smile'|'squint'|'brow';
export function expressionMorph(name:string):ExpressionMorph|null{
  const key=name.toLowerCase().replace(/[^a-z]/g,'');
  if(/^(mouthsmile|smile)(left|right|l|r)?$/.test(key))return 'smile';
  if(/^(eyesquint|squint)(left|right|l|r)?$/.test(key))return 'squint';
  if(/^(browinnerup|browouterup|browraise)(left|right|l|r)?$/.test(key))return 'brow';
  return null;
}
