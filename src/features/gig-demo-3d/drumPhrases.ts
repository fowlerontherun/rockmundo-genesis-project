import { ease } from './showMotion';

type Point=[number,number,number];
const mix=(a:Point,b:Point,u:number):Point=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
/** Alternating sixteenth-note tom/snare fills. Each hand gets its own
 * half-beat cycle; move between drums while the stick is raised, not at impact. */
export function drumPhrase(rhythm:number,side:number,section:string,progress:number,energy:number,enabled:boolean,jazz=false){
  if(!enabled||![rhythm,progress,energy].every(Number.isFinite)||!['chorus','outro','breakdown','solo'].includes(section))return null;
  const bar=((rhythm%8)+8)%8;
  const strength=ease((bar-6)/.25)*(1-ease((bar-7.75)/.25))*ease(progress/.12)*(1-ease((progress-.88)/.12))*ease((energy-.38)/.4);
  if(strength<.001)return null;
  const clock=bar*4+(side>0?0:.5),step=Math.floor(clock),fraction=clock-step;
  const left:Point[]=[[.29,1.12,.8],[0,1.12,1],[.68,.86,.79],[.29,1.12,.8]];
  const right:Point[]=[[-.39,.94,.43],[.29,1.12,.8],[-.52,1.04,.38],[-.39,.94,.43]];
  const targets=side>0?left:right;
  if(jazz)left[1]=left[0];
  const index=step%targets.length;
  const next=targets[(index+1)%targets.length];
  const target=mix(targets[index],next,ease((fraction-.12)/.50));
  const rebound=Math.sin(Math.PI*fraction)**2;
  return {target,lift:.035+.20*rebound,strength,shoulder:rebound*strength*.07};
}
