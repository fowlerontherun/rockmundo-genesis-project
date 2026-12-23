import { ease } from './showMotion';

export type CrowdNeighbour={rank:number;x:number;z:number};
export type NeighbourPair={a:CrowdNeighbour;b:CrowdNeighbour;offset:number};

/** Pair nearby side-by-side fans once, independently of batch/attendance order.
 * Prefer short lateral gaps in the same row; never assign a fan twice. */
export function planCrowdNeighbours(fans:readonly CrowdNeighbour[]):NeighbourPair[]{
  const sorted=[...fans].filter(f=>[f.rank,f.x,f.z].every(Number.isFinite)).sort((a,b)=>a.rank-b.rank);
  const candidates:{a:CrowdNeighbour;b:CrowdNeighbour;distance:number}[]=[];
  for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){
    const a=sorted[i],b=sorted[j],dx=Math.abs(a.x-b.x),dz=Math.abs(a.z-b.z);
    if(dx<.45||dx>1.12||dz>.42)continue;
    candidates.push({a,b,distance:Math.hypot(dx,dz)});
  }
  candidates.sort((a,b)=>a.distance-b.distance||a.a.rank-b.a.rank||a.b.rank-b.b.rank);
  const assigned=new Set<number>(),pairs:NeighbourPair[]=[];
  for(const {a,b} of candidates){
    if(assigned.has(a.rank)||assigned.has(b.rank))continue;
    assigned.add(a.rank);assigned.add(b.rank);
    const hash=Math.imul(a.rank+1,73856093)^Math.imul(b.rank+1,19349663);
    pairs.push({a,b,offset:(hash>>>0)/4294967295*20});
  }
  return pairs;
}

export function neighbourCheer(pair:NeighbourPair,rank:number,seconds:number,energy:number,attendance:number,enabled:boolean){
  if(!enabled||![seconds,energy,attendance].every(Number.isFinite)||pair.a.rank>=attendance||pair.b.rank>=attendance)return null;
  const self=pair.a.rank===rank?pair.a:pair.b.rank===rank?pair.b:null;
  if(!self)return null;
  const other=self===pair.a?pair.b:pair.a;
  // The reply follows the initiating fan by a fraction of a second.
  const time=Math.max(0,seconds)+pair.offset;
  const cycle=Math.floor(time/20);
  const first=cycle%2===0?pair.a:pair.b;
  const local=time%20-(self===first?0:.19);
  const strength=ease((energy-.48)/.35)*ease((local-3)/.5)*(1-ease((local-5.05)/.65));
  if(strength<=.001)return null;
  const side=Math.sign(other.x-self.x);
  const cheer=ease((local-3.55)/.35)*(1-ease((local-4.65)/.45))*strength;
  return {yaw:-side*.37*strength,roll:-side*.035*strength,cheer,lift:.045*cheer*Math.pow(Math.max(0,Math.sin((local-3.55)*Math.PI*4)),2)};
}
