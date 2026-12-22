import type { PerformanceSection } from './liveTypes';
import type { Point3, PerformerCameraPose } from './venueCameraAngles';

export type CameraSubject = { id:string; visible:boolean; position:Point3; role:string; reservedRoute:boolean; partnerId?:string; exchanging?:boolean };

/** Select from reserved routes, not instantaneous velocity. Keep the same
 * subject when a musician pauses, pivots or arrives at their destination. */
export function actionCameraSubjects(subjects:readonly CameraSubject[],seconds:number,section:PerformanceSection|undefined,focusId:string|null|undefined,enabled:boolean):CameraSubject[]{
  if(!enabled||!Number.isFinite(seconds)) return [];
  const visible=subjects.filter(s=>s.visible);
  if(section==='solo'){
    const solo=visible.find(s=>s.id===focusId);
    return solo&&['guitar','bass','vocals'].includes(solo.role)?[solo]:[];
  }
  if(!section||!['verse','chorus','outro'].includes(section))return [];
  // Preserve the regular director grammar for most shots.
  if(Math.floor(Math.max(0,seconds)/9)%3!==1)return [];
  const routes=visible.filter(s=>s.reservedRoute);
  if(!routes.length)return [];
  const exchange=routes.filter(s=>s.exchanging);
  if(exchange.length>=2)return exchange.slice(0,2);
  const lead=routes.find(s=>s.id===focusId)??routes[0];
  const partner=visible.find(s=>s.id===lead.partnerId);
  return partner&&partner.id!==lead.id?[lead,partner]:[lead];
}

/** Full-body lens for a moving soloist. Leave floor and overhead room for
 * kneels, jumps and raised instruments; respect narrow mobile viewports. */
export function frameActionSolo(subject:Point3,stageHeight:number,aspect:number):PerformerCameraPose{
  const safeAspect=Number.isFinite(aspect)?Math.max(.4,Math.min(3,aspect)):1;
  const fov=44;
  const tanV=Math.tan(fov*Math.PI/360),tanH=tanV*safeAspect;
  const y=Math.min(stageHeight+.25,Math.max(stageHeight,subject[1]))+1.12;
  const distance=Math.max(4.5,1.48/tanV,1.35/tanH);
  return {target:[subject[0],y,subject[2]],position:[subject[0],y+.18*distance,subject[2]+distance],fov};
}
