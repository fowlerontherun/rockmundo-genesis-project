import { ease } from './showMotion';

/** A neutral inter-song bridge, derived entirely from recorded song boundaries.
 * No history, timers or dependence on the previously rendered frame. */
export function songLightingBridge(positionMs:number,startMs:number,endMs:number,hasPrevious:boolean,nextStartMs:number|undefined,enabled:boolean){
  if(!enabled||![positionMs,startMs,endMs].every(Number.isFinite)||endMs<=startMs||positionMs<startMs)return 0;
  const duration=endMs-startMs;
  const incoming=hasPrevious?1-ease((positionMs-startMs)/Math.min(2200,duration/3)):0;
  const hasNext=nextStartMs!==undefined&&Number.isFinite(nextStartMs)&&nextStartMs>startMs;
  const boundary=hasNext?Math.min(endMs,nextStartMs!):endMs;
  const outgoing=hasNext&&positionMs<nextStartMs!?
    ease((positionMs-boundary+Math.min(1400,(boundary-startMs)/3))/Math.min(1400,(boundary-startMs)/3)):0;
  return Math.max(incoming,outgoing);
}

export function songBridgeLighting(amount:number,enabled:boolean){
  const blend=enabled&&Number.isFinite(amount)?Math.max(0,Math.min(1,amount)):0;
  return {blend,level:.68,front:1-.18*blend,rim:1+.08*blend,colorMix:.76*blend,beam:1-.36*blend};
}
