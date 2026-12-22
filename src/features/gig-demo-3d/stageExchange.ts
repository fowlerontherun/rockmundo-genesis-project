import type { StageBounds,StagePoint,StageTravel,StageTurn } from './stageLocomotion';
import type { EnsembleMember } from './ensembleTravel';
import { ease } from './showMotion';

export type StageExchange = { first:EnsembleMember; second:EnsembleMember; centre:StagePoint; radius:number; direction:number };
const distance=(a:StagePoint,b:StagePoint)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));

/** Both performers occupy opposite sides of one circle. Unlike two
 * independently timed straight routes, their separation cannot collapse.
 * Reserve the entire circle against all other marks and floor equipment. */
export function planStageExchange(members:readonly EnsembleMember[],bounds:StageBounds,cycle:number,cycleSeconds:number):StageExchange|null {
  if(cycleSeconds<11 || bounds.maxX-bounds.minX<9 || bounds.maxZ-bounds.minZ<4.5) return null;
  const mobile=members.filter(m=>m.mobile);
  for(let i=0;i<mobile.length;i++){
    const first=mobile[(cycle+i)%mobile.length];
    for(let j=1;j<mobile.length;j++){
      const second=mobile[(cycle+i+j)%mobile.length];
      const radius=distance(first.home,second.home)/2;
      if(radius<1.2||radius>2.55||Math.abs(first.home[1]-second.home[1])>.05) continue;
      const centre:StagePoint=[(first.home[0]+second.home[0])/2,first.home[1],(first.home[2]+second.home[2])/2];
      // Keep a body-width margin inside the deck in addition to the route bounds.
      if(centre[0]-radius<bounds.minX+.2||centre[0]+radius>bounds.maxX-.2||centre[2]-radius<bounds.minZ+.2||centre[2]+radius>bounds.maxZ-.2) continue;
      if(members.some(m=>m.id!==first.id&&m.id!==second.id&&Math.abs(distance(centre,m.home)-radius)<m.clearance+.25)) continue;
      return {first,second,centre,radius,direction:cycle%8<4?1:-1};
    }
  }
  return null;
}

export function sampleStageExchange(exchange:StageExchange,member:EnsembleMember,seconds:number,cycleSeconds:number):StageTravel {
  const other=member.id===exchange.first.id?exchange.second:exchange.first;
  const rest=(position:StagePoint,travelDistance=0):StageTravel=>({position,walking:false,travelYaw:0,travelSpeed:0,travelDistance,running:false});
  if(!Number.isFinite(seconds)||cycleSeconds<=0) return rest(member.home);
  const t=clamp(seconds/cycleSeconds)*12;
  const arc=exchange.radius*Math.PI;
  if(t<=.4) return rest(member.home);
  if(t>=11.6) return rest(member.home,2*arc);
  if(t>=5.1&&t<=6.9) return rest(other.home,arc);
  const returning=t>6.9;
  const start=returning?other.home:member.home;
  const p=clamp((t-(returning?6.9:.4))/4.7);
  const turn=.12, u=clamp((p-turn)/(1-2*turn));
  const startAngle=Math.atan2(start[2]-exchange.centre[2],start[0]-exchange.centre[0]);
  const angle=startAngle+exchange.direction*Math.PI*ease(u);
  const heading=(a:number)=>wrap(Math.atan2(-Math.sin(a)*exchange.direction,Math.cos(a)*exchange.direction));
  const initialYaw=heading(startAngle), endYaw=heading(startAngle+exchange.direction*Math.PI);
  const travelYaw=p<turn?initialYaw*ease(p/turn):p>1-turn?endYaw*ease((1-p)/turn):heading(angle);
  const pivot:StageTurn|undefined=p>0&&p<turn&&Math.abs(initialYaw)>.12?{fromYaw:0,toYaw:initialYaw,progress:p/turn}:
    p>1-turn&&p<1&&Math.abs(endYaw)>.12?{fromYaw:endYaw,toYaw:0,progress:(p-(1-turn))/turn}:undefined;
  const speed=arc*6*u*(1-u)/(4.7*cycleSeconds/12*(1-2*turn));
  const position:StagePoint=u===0?start:u===1?(returning?member.home:other.home):[
    exchange.centre[0]+exchange.radius*Math.cos(angle),member.home[1],exchange.centre[2]+exchange.radius*Math.sin(angle)];
  return {position,walking:speed>.001,travelYaw,travelSpeed:speed,travelDistance:(returning?arc:0)+arc*ease(u),running:speed>1.65,...(pivot?{turn:pivot}:{})};
}
