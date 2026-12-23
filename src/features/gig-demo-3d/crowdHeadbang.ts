import { ease } from './showMotion';

export function headbangAngle(phase:number,amount:number){
  if(!Number.isFinite(phase)||!Number.isFinite(amount)||amount<=0)return 0;
  const activity=ease((.5+.5*Math.sin(phase*.63)-.18)/.48);
  return (.09+.15*Math.sin(phase*5.1)+.035*Math.sin(phase*2.55))*Math.min(1,amount)*activity;
}

/** Rotate the head around a neck-level pivot, with feathered neck and
 * shoulder boundaries. Use the neutral vertex to exclude hands and arms. */
export function headbangVertex(p:readonly [number,number,number],rest:readonly [number,number,number],angle:number,pivot=1.44):[number,number,number]{
  if(angle===0)return [p[0],p[1],p[2]];
  const weight=ease((rest[1]-pivot)/.18)*(1-ease((Math.abs(rest[0])-.15)/.11));
  const a=angle*weight,y=p[1]-pivot,z=p[2],c=Math.cos(a),s=Math.sin(a);
  return [p[0],pivot+y*c-z*s,y*s+z*c];
}

export const CROWD_HEADBANG_GLSL=`
float headbangAngle(float phase,float amount){
  float activity=smoothstep(.18,.66,.5+.5*sin(phase*.63));
  return (.09+.15*sin(phase*5.1)+.035*sin(phase*2.55))*clamp(amount,0.,1.)*activity;
}
vec3 headbangVertex(vec3 p,vec3 rest,float angle,float pivot){
  if(abs(angle)<.00001)return p;
  float weight=smoothstep(pivot,pivot+.18,rest.y)*(1.-smoothstep(.15,.26,abs(rest.x)));
  float a=angle*weight,y=p.y-pivot,z=p.z;
  float c=cos(a),s=sin(a);
  return vec3(p.x,pivot+y*c-z*s,y*s+z*c);
}
`;
