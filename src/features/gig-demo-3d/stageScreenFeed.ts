import * as T from 'three';
import type { PerformanceSection } from './liveTypes';

export const SCREEN_FEED_SIZE=384;
export const SCREEN_FEED_INTERVAL=.25;
type Subject={id:string;role:string;position:readonly [number,number,number];visible:boolean;vocals:boolean};
export function screenFeedSubject(subjects:readonly Subject[],seconds:number,section:PerformanceSection,focusId:string|null){
  const visible=subjects.filter(s=>s.visible);
  if(!visible.length)return undefined;
  const featured=visible.find(s=>s.id===focusId);
  if(section==='solo'&&featured)return featured;
  const lead=visible.find(s=>s.vocals)??visible[0];
  const strings=visible.find(s=>s.role==='guitar'||s.role==='bass')??lead;
  const drum=visible.find(s=>s.role==='drums')??lead;
  if(section==='breakdown')return drum;
  const shot=Math.floor(Math.max(0,Number.isFinite(seconds)?seconds:0)/6)%4;
  return [lead,strings,lead,drum][shot];
}
export function screenFeedPose(subject:Subject){
  const seated=subject.role==='drums';
  const target:[number,number,number]=[subject.position[0],subject.position[1]+(seated?1.0:1.24),subject.position[2]];
  const position:[number,number,number]=[target[0]+(seated?1.65:.7),target[1]+(seated ? .85 : .27),target[2]+(seated?3.6:3.2)];
  return {target,position,fov:43};
}

/** One low-resolution feed shared by both wings. Hide its own screen faces
 * during capture; restore the renderer and original materials on every exit.
 * The crowd is omitted from the auxiliary render, not the main camera. */
export function buildStageScreenFeed(scene:T.Scene,renderer:T.WebGLRenderer){
  const screens:{mesh:T.Mesh;original:T.MeshStandardMaterial}[]=[];
  scene.traverse(object=>{
    if(object instanceof T.Mesh&&/^stage-side-screen-[-\d]+-display$/.test(object.name)&&object.material instanceof T.MeshStandardMaterial)
      screens.push({mesh:object,original:object.material});
  });
  if(!screens.length)return null;
  const camera=new T.PerspectiveCamera(43,1,.08,80);
  let target:T.WebGLRenderTarget|null=null,material:T.MeshBasicMaterial|null=null;
  let lastTime=-Infinity,active=false,captureFailed=false;
  const restore=()=>{
    if(active)screens.forEach(({mesh,original})=>{mesh.material=original;});
    active=false;lastTime=-Infinity;
  };
  return {
    update(seconds:number,subject:Subject|undefined,enabled:boolean){
      if(!enabled||!subject||!Number.isFinite(seconds)){restore();return;}
      if(captureFailed)return;
      if(active&&seconds>=lastTime&&seconds-lastTime<SCREEN_FEED_INTERVAL)return;
      if(!target){
        target=new T.WebGLRenderTarget(SCREEN_FEED_SIZE,SCREEN_FEED_SIZE,{depthBuffer:true,stencilBuffer:false});
        target.texture.name='concert-live-wing-feed';
        material=new T.MeshBasicMaterial({map:target.texture,color:'#aab9cd',toneMapped:true});
      }
      const pose=screenFeedPose(subject);
      camera.position.fromArray(pose.position);camera.lookAt(new T.Vector3(...pose.target));
      const hidden:T.Object3D[]=[];
      const hide=(object:T.Object3D)=>{if(object.visible){hidden.push(object);object.visible=false;}};
      screens.forEach(({mesh})=>hide(mesh));
      scene.traverse(object=>{
        if(object.name==='venue-distant-audience'||object.name==='crowd-phone-screens'||object.name==='crowd-ground-contact-shadows'||object.name.startsWith('crowd-variant-')||object.name.startsWith('venue-haze-beam-')||object.name==='concert-stage-mist')hide(object);
      });
      const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
      const shadowAuto=renderer.shadowMap.autoUpdate,shadowNeeds=renderer.shadowMap.needsUpdate;
      try{
        renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
        renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
        screens.forEach(({mesh})=>{mesh.material=material!;});
        active=true;lastTime=seconds;
      }catch{
        captureFailed=true;restore();
      }finally{
        renderer.setRenderTarget(previous,face,mip);
        renderer.shadowMap.autoUpdate=shadowAuto;renderer.shadowMap.needsUpdate=shadowNeeds;
        hidden.forEach(object=>{object.visible=true;});
      }
    },
    dispose(){restore();material?.dispose();target?.dispose();material=null;target=null;}
  };
}
