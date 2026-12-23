import * as T from 'three';
import type { VenueProfile } from './venueProfile';
import { ease } from './showMotion';

export const MAX_CONTACT_FEET=24;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function stageFloorFinish(kind:string){
  switch(kind){
    case 'timber':return {roughness:.67,metalness:.03,reflection:.44,bump:.027};
    case 'metal':return {roughness:.72,metalness:.25,reflection:.37,bump:.012};
    case 'concrete':return {roughness:.89,metalness:0,reflection:.20,bump:.025};
    default:return {roughness:.88,metalness:0,reflection:.18,bump:.018};
  }
}
/** The soft patch is clipped to the main deck. Do not float shadows over
 * the audience, access stairs or gaps outside the performer blocking area. */
export function footContact(p:Pick<VenueProfile,'stageWidth'|'stageDepth'|'stageHeight'>,x:number,y:number,z:number){
  if(![x,y,z].every(Number.isFinite))return null;
  const height=y-p.stageHeight;
  if(height<-.14||height>.65)return null;
  const rise=clamp(Math.max(0,height)/.55);
  const radius=.18+.10*rise;
  if(Math.abs(x)+radius>p.stageWidth/2||z-radius<.65-p.stageDepth||z+radius>.65)return null;
  const opacity=.27*(1-ease(rise));
  if(opacity<.004)return null;
  return {x,z,y:p.stageHeight+.008,radius,opacity};
}

/** One instanced draw call; no additional shadow cameras or render targets.
 * Per-foot fade is stored in instance colour, independent of stage lights. */
export function buildStageContact(scene:T.Scene,p:VenueProfile){
  const geometry=new T.PlaneGeometry(2,2);
  geometry.rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
    uniforms:{house:{value:0}},
    vertexShader:`varying vec2 shadowUv;varying float shadowAlpha;
void main(){shadowUv=uv;shadowAlpha=instanceColor.r;
gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float house;varying vec2 shadowUv;varying float shadowAlpha;
void main(){float r=length((shadowUv-.5)*2.);
float a=(1.-smoothstep(.05,1.,r))*shadowAlpha*(1.-.35*house);
gl_FragColor=vec4(0.,0.,0.,a);}`,
  });
  const mesh=new T.InstancedMesh(geometry,material,MAX_CONTACT_FEET);
  mesh.name='stage-foot-contact-shadows';
  mesh.setColorAt(0,new T.Color(0,0,0));
  mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);
  const transform=new T.Object3D(),color=new T.Color();
  return (feet:readonly T.Vector3[],enabled:boolean,houseLight:number)=>{
    mesh.count=0;mesh.visible=enabled;
    if(!enabled)return;
    material.uniforms.house.value=Number.isFinite(houseLight)?clamp(houseLight):0;
    for(const foot of feet){
      if(mesh.count>=MAX_CONTACT_FEET)break;
      const shadow=footContact(p,foot.x,foot.y,foot.z);
      if(!shadow)continue;
      transform.position.set(shadow.x,shadow.y,shadow.z);
      transform.scale.set(shadow.radius,1,shadow.radius*.83);
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count,transform.matrix);
      mesh.setColorAt(mesh.count,color.setRGB(shadow.opacity,0,0));
      mesh.count++;
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  };
}
