import * as T from 'three';
import { ease } from './showMotion';

export function audienceContact(x:number,y:number,z:number,scale:number,enabled:boolean){
  if(!enabled||![x,y,z,scale].every(Number.isFinite)||y<-.12||y>.65||scale<=0)return null;
  const rise=ease(Math.max(0,y)/.55);
  const size=Math.max(.75,Math.min(1.35,scale));
  const opacity=.23*(1-rise);
  if(opacity<.004)return null;
  return {x,z,y:.012,width:(.28+.09*rise)*size,depth:(.22+.07*rise)*size,opacity};
}

/** One soft shadow per visible standing fan. Reuse the batch and scratch
 * matrix throughout playback; never create lights or individual shadow maps. */
export function buildAudienceContact(scene:T.Scene,capacity:number){
  const geometry=new T.PlaneGeometry(2,2);
  geometry.rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
    uniforms:{house:{value:0}},
    vertexShader:`varying vec2 contactUv;varying float contactAlpha;
void main(){contactUv=uv;contactAlpha=instanceColor.r;
gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float house;varying vec2 contactUv;varying float contactAlpha;
void main(){float r=length((contactUv-.5)*2.);
float a=(1.-smoothstep(.08,1.,r))*contactAlpha*(1.-.3*house);
gl_FragColor=vec4(0.,0.,0.,a);}`,
  });
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.name='crowd-ground-contact-shadows';
  mesh.setColorAt(0,new T.Color(0,0,0));
  mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.count=0;mesh.visible=false;scene.add(mesh);
  const transform=new T.Object3D(),color=new T.Color();
  return {
    begin(enabled:boolean,house:number){
      mesh.count=0;mesh.visible=enabled;
      material.uniforms.house.value=Number.isFinite(house)?Math.max(0,Math.min(1,house)):0;
    },
    add(x:number,y:number,z:number,scale:number,enabled:boolean){
      if(!mesh.visible||mesh.count>=capacity)return;
      const patch=audienceContact(x,y,z,scale,enabled);
      if(!patch)return;
      transform.position.set(patch.x,patch.y,patch.z);
      transform.scale.set(patch.width,1,patch.depth);
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count,transform.matrix);
      mesh.setColorAt(mesh.count,color.setRGB(patch.opacity,0,0));
      mesh.count++;
    },
    end(){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    },
    hide(){mesh.count=0;mesh.visible=false;},
  };
}
