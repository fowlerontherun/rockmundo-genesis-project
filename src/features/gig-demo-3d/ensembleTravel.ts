import { performanceStyle, genreTravelAllowed, type PerformanceStyle } from './genrePerformance';
import { planStageExchange, sampleStageExchange, type StageExchange } from './stageExchange';
import { stageSegmentClear, stageRoamTarget, stageRoam, type StagePoint, type StageBounds, type StageObstacle, type StageTravel } from './stageLocomotion';

export type EnsembleMember = { id:string; home:StagePoint; role:string; mobile:boolean; clearance:number };
type Route = { member:EnsembleMember; target:StagePoint; delay:number; partnerId?:string; spin?:boolean; exchange?:StageExchange };
export type EnsembleTravel = StageTravel & { partnerId?:string; partnerBlend?:number; exchanging?:boolean };
const distance=(a:StagePoint,b:StagePoint)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const pointSegment=(p:StagePoint,a:StagePoint,b:StagePoint)=>{
  const x=b[0]-a[0],z=b[2]-a[2],d=x*x+z*z;
  const u=d?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[2]-a[2])*z)/d)):0;
  return Math.hypot(p[0]-a[0]-x*u,p[2]-a[2]-z*u);
};
const cross=(a:StagePoint,b:StagePoint,c:StagePoint)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);

/** Reserve both complete routes (including the return) rather than checking
 * only the current frame or hoping the timing avoids a crossing. */
export function ensembleRoutesClear(a:StagePoint,b:StagePoint,c:StagePoint,d:StagePoint,clearance:number) {
  const intersects=cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0;
  return !intersects && Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b)) >= clearance;
}

function approach(home:StagePoint,partner:StagePoint,bounds:StageBounds,obstacles:StageObstacle[],maxDistance:number):StagePoint|null {
  const metres=distance(home,partner);
  if(metres<2.3) return null;
  const length=Math.min(maxDistance,metres-1.75);
  const x=home[0]+(partner[0]-home[0])*length/metres,z=home[2]+(partner[2]-home[2])*length/metres;
  const target:StagePoint=[x,home[1],z];
  return x>=bounds.minX&&x<=bounds.maxX&&z>=bounds.minZ&&z<=bounds.maxZ&&length>=.65&&stageSegmentClear(home,target,obstacles)?target:null;
}

/** Deterministic planning from stable cycle-start marks. A larger deck can
 * support two independent paths; cramped stages stay single-performer. */
export function planEnsembleRoutes(members:readonly EnsembleMember[],bounds:StageBounds,cycle:number,cycleSeconds:number,energetic:boolean,style:PerformanceStyle=performanceStyle(null)):Route[] {
  const mobile=members.filter(m=>m.mobile);
  if(!mobile.length || !genreTravelAllowed(style,cycle)) return [];
  if (style.exchanges && cycle%4===2) {
    const exchange=planStageExchange(members,bounds,cycle,cycleSeconds);
    if(exchange) return [
      {member:exchange.first,target:exchange.second.home,delay:0,exchange},
      {member:exchange.second,target:exchange.first.home,delay:0,exchange},
    ];
  }
  const routes:Route[]=[];
  const limit=Math.min(style.maxRoamers,bounds.maxX-bounds.minX>=9 && bounds.maxZ-bounds.minZ>=4.5?2:1);
  for(let i=0;i<mobile.length && routes.length<limit;i++){
    const member=mobile[((cycle+i)%mobile.length+mobile.length)%mobile.length];
    if(routes.some(r=>r.partnerId===member.id)) continue;
    const obstacles=members.filter(m=>m.id!==member.id).map(m=>({position:m.home,clearance:m.clearance}));
    const partners=members.filter(m=>m.id!==member.id&&m.mobile&&!routes.some(r=>r.member.id===m.id));
    const partner=partners[(cycle+i)%Math.max(1,partners.length)];
    const preferred=cycle%3===1&&partner?approach(member.home,partner.home,bounds,obstacles,3.6*cycleSeconds/12*style.travelScale):null;
    for(let n=0;n<8;n++){
      const rawTarget=n===0&&preferred?preferred:stageRoamTarget(member.home,bounds,obstacles,cycle+i+n,member.role,energetic,cycleSeconds);
      const target:StagePoint|null=rawTarget && !(n===0&&preferred) ? [member.home[0]+(rawTarget[0]-member.home[0])*style.travelScale,member.home[1],member.home[2]+(rawTarget[2]-member.home[2])*style.travelScale] : rawTarget;
      if(!target || !routes.every(r=>ensembleRoutesClear(member.home,target,r.member.home,r.target,r.spin?2:1.45))) continue;
      const spin=style.spins && member.role==='vocals' && energetic && cycleSeconds>=10 && limit===2 && cycle%4===0 && !(n===0&&preferred)
        && obstacles.every(o=>distance(target,o.position)>=Math.max(1.85,o.clearance+.55))
        && routes.every(r=>ensembleRoutesClear(member.home,target,r.member.home,r.target,2));
      routes.push({member,target,delay:routes.length*.65*cycleSeconds/12,partnerId:n===0&&preferred?partner?.id:undefined,spin}); break;
    }
  }
  return routes;
}
export function sampleEnsembleRoutes(routes:readonly Route[],seconds:number,cycleSeconds:number):Map<string,EnsembleTravel> {
  return new Map<string,EnsembleTravel>(routes.map(({member,target,delay,partnerId,spin,exchange}): [string,EnsembleTravel]=>{
    if(exchange) return [member.id,{...sampleStageExchange(exchange,member,seconds,cycleSeconds),exchanging:true}];
    const local=seconds-delay;
    const travel=local<0 || local>=cycleSeconds-delay?stageRoam(member.home,null,0,cycleSeconds):stageRoam(member.home,target,local,cycleSeconds,spin);
    const t=local*12/cycleSeconds;
    const blend=partnerId?Math.max(0,Math.min(1,(t-4.5)/.4,(6.5-t)/.4)):0;
    return [member.id,{...travel,partnerId,partnerBlend:blend}];
  }));
}
