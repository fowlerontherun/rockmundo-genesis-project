import * as T from 'three';

const clamp=(v:number,min=0,max=1)=>Math.max(min,Math.min(max,v));
const smooth=(v:number)=>{const u=clamp(v);return u*u*(3-2*u);};

/** World-space cable routing. The output jack and input stay exactly attached,
 * the floor loop rests on the stage rather than following a jumping avatar,
 * and slack tightens as the distance to the fixed backline grows.
 * This is a visual sag approximation, not a fixed-length rope simulation. */
export function stageCablePath(jack:T.Vector3,input:T.Vector3,floorY:number,seconds:number,phase:number,speed:number,reduced:boolean):T.Vector3[]{
  const delta=input.clone().sub(jack);delta.y=0;
  const distance=delta.length();
  const toward=distance>.001?delta.multiplyScalar(1/distance):new T.Vector3(0,0,-1);
  const side=new T.Vector3(toward.z,0,-toward.x);
  const slack=(1-smooth((distance-.65)/3.7))*.24;
  const motion=reduced||![seconds,phase,speed].every(Number.isFinite)?0:Math.sin(seconds*4.1+phase)*smooth(speed/2.2)*.045;
  const ground=Math.min(floorY, input.y, jack.y);
  const drop=jack.clone().addScaledVector(toward,Math.min(.34,distance*.28)).addScaledVector(side,slack*.5+motion);
  drop.y=ground;
  const exit=jack.clone().addScaledVector(toward,.045);
  exit.y=Math.max(ground,jack.y-.11);
  const sag=drop.clone().lerp(exit,.4);
  sag.y=ground+(exit.y-ground)*.32;
  sag.addScaledVector(side,slack*.3+motion);
  const loop=drop.clone().lerp(new T.Vector3(input.x,ground,input.z),.47).addScaledVector(side,slack);
  const approach=new T.Vector3(input.x,ground,input.z).lerp(drop,.12);
  return [jack.clone(),exit,sag,drop,loop,approach,input.clone()];
}

/** Outward-only strap clearance changes along the free front/rear spans.
 * Shoulder contact and both instrument attachment points remain untouched. */
export function animateStrapSpans(points:readonly T.Vector3[],seconds:number,phase:number,speed:number,lift:number,drop:number,reduced:boolean):T.Vector3[]{
  const result=points.map(p=>p.clone());
  if(reduced||result.length!==7||![seconds,phase,speed,lift,drop].every(Number.isFinite))return result;
  const walk=smooth(speed/2),jump=smooth(lift/.24),kneel=smooth(drop/.45);
  const pulse=.5+.5*Math.sin(seconds*5.7+phase-.55);
  const slack=clamp(walk*.016*pulse+jump*.012+kneel*.014,0,.035);
  // Indices 2 and 3 wrap the shoulder. Leave those and the anchors fixed.
  result[1].z+=slack;
  result[4].z-=slack*.45;
  result[5].z-=slack;
  return result;
}
