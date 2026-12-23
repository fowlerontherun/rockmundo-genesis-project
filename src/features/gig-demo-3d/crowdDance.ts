import { ease } from './showMotion';

export type CrowdDanceStyle={sway:number;nod:number;bounce:number;rate:number};
export function crowdDanceStyle(genre?:string|null):CrowdDanceStyle{
  const label=(genre??'').toLowerCase();
  if(/metal|hardcore|punk/.test(label))return {sway:.45,nod:1,bounce:.85,rate:1.3};
  if(/jazz|acoustic|folk|classical|country/.test(label))return {sway:.55,nod:.25,bounce:.08,rate:.65};
  if(/electronic|dance|techno|house|trance|disco/.test(label))return {sway:1,nod:.35,bounce:1,rate:1.15};
  if(/indie|alternative|britpop/.test(label))return {sway:.8,nod:.55,bounce:.4,rate:.85};
  if(/pop|r&b/.test(label))return {sway:.95,nod:.3,bounce:.65,rate:1};
  return {sway:.7,nod:.7,bounce:.65,rate:1};
}
export function ordinaryCrowdDance(reaction:string){
  return /^(bounce|dance|auto)$/.test(reaction);
}
export const CROWD_DANCE_GLSL=`
float danceParticipation(float t,float p){
  return smoothstep(.22,.67,.5+.5*sin(t*.71+p*37.));
}
`;
/** Identity-specific active/rest pockets; no random frame state or horizontal
 * translation, so the normal attendance and collision layout is preserved. */
export function crowdDance(seconds:number,identity:number,energy:number,style:CrowdDanceStyle,enabled:boolean){
  if(!enabled||energy<=0||![seconds,identity,energy].every(Number.isFinite))return {pitch:0,roll:0,lift:0};
  const t=Math.max(0,seconds),p=Math.max(0,Math.min(1,identity)),e=ease(energy);
  const participation=ease((.5+.5*Math.sin(t*.71+p*37)-.22)/.45);
  const phase=t*(.85+.3*p)*style.rate+p*19;
  const pulse=Math.max(0,Math.sin(phase*Math.PI*4));
  return {
    pitch:.105*style.nod*Math.sin(phase*Math.PI*2)*e*participation,
    roll:.065*style.sway*Math.sin(phase*Math.PI)*e*participation,
    lift:.095*style.bounce*pulse*pulse*e*participation,
  };
}
