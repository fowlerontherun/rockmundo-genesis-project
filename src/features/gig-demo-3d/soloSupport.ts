import { smoothMotion } from './performanceMotion';

export type SoloSupportMember={id:string;position:readonly number[];available:boolean};
export function soloSupportCue(soloist:SoloSupportMember|undefined,members:readonly SoloSupportMember[],seconds:number,progress:number,energy:number,enabled:boolean){
  if(!enabled||!soloist?.available||![seconds,progress,energy,...soloist.position].every(Number.isFinite))return null;
  const candidates=members.filter(member=>{
    if(!member.available||member.id===soloist.id||![...member.position].every(Number.isFinite))return false;
    const distance=Math.hypot(member.position[0]-soloist.position[0],member.position[2]-soloist.position[2]);
    return distance>=1.2&&distance<=6&&Math.abs(member.position[1]-soloist.position[1])<=.3;
  }).sort((a,b)=>a.id.localeCompare(b.id));
  if(!candidates.length)return null;
  const clock=Math.max(0,seconds),cycle=Math.floor(clock/4.5),local=clock%4.5;
  const weight=smoothMotion((local-.65)/.45)*(1-smoothMotion((local-2.6)/.65))
    *smoothMotion(progress/.15)*(1-smoothMotion((progress-.82)/.18))*smoothMotion((energy-.35)/.5);
  if(weight<=.001)return null;
  return {id:candidates[cycle%candidates.length].id,weight};
}

/** A restrained nod and free-hand presentation, without crossing the mic arm. */
export function soloSupportPose(seconds:number,weight:number,localPartnerX:number,localPartnerZ:number){
  if(![seconds,weight,localPartnerX,localPartnerZ].every(Number.isFinite)||weight<=0)return {nod:0,arm:0,target:[.32,1.3,.3] as [number,number,number]};
  const w=Math.max(0,Math.min(1,weight));
  const nod=(.025+.085*Math.pow(Math.max(0,Math.sin(seconds*Math.PI*4)),2))*w;
  const arm=smoothMotion((localPartnerX+.12)/.45)*smoothMotion((localPartnerZ+.35)/.65)*w;
  return {nod,arm,target:[.34+.16*smoothMotion(localPartnerX/2),1.44,.38] as [number,number,number]};
}
