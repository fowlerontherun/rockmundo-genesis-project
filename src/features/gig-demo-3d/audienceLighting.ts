import type { VenueProfile } from './venueProfile';
import type { LightPosition } from './venueLightShow';
import type { PerformanceSection } from './liveTypes';
import { ease } from './showMotion';

export type AudienceSweep = { target:LightPosition; blend:number; intensity:number; angle:number; penumbra:number };
/** Reserve one existing non-shadowed rear beam; never steal a face key or
 * allocate another physical light. Small stages retain the original rig. */
export function audienceSweepFixture(p:VenueProfile,positions:readonly LightPosition[],shadowed:readonly number[],beamCount:number):number{
  if(p.capacity<1000||p.production==='portable'||p.kind==='tv_studio')return -1;
  return positions.findIndex((source,i)=>i<beamCount && !shadowed.includes(i) && source[2]<=.65-p.stageDepth*.40);
}

/** Slow sweep only in selected energetic sections, with neutral returns at
 * section boundaries. No flashing, global exposure changes or new lights. */
export function audienceSweepCue(p:VenueProfile,seconds:number,section:PerformanceSection|undefined,progress:number,energy:number,occupancy:number,enabled:boolean):AudienceSweep|null{
  if(!enabled||![seconds,progress,energy,occupancy].every(Number.isFinite)||!['chorus','outro'].includes(section??''))return null;
  const clock=((seconds%24)+24)%24;
  if(clock<10||clock>=17)return null;
  const envelope=ease((clock-10)/1.5)*(1-ease((clock-15.5)/1.5))*ease((progress-.10)/.15)*(1-ease((progress-.78)/.17));
  const blend=envelope*ease((energy-.58)/.27)*ease((occupancy-.25)/.30);
  if(blend<=.001)return null;
  const t=(clock-10)/7;
  const direction=Math.floor(Math.max(0,seconds)/24)%2===0?1:-1;
  const target:LightPosition=[direction*(-.29+.58*ease(t))*p.crowdWidth,1.05,2.15+Math.min(14,p.crowdDepth*.38)*(.75+.25*Math.sin(Math.PI*t))];
  return {target,blend,intensity:.48,angle:.14,penumbra:.85};
}
