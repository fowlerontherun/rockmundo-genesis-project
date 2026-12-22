import * as T from 'three';
import type { VenueProfile } from './venueProfile';
import type { DemoQuality } from './config';
import type { PerformanceSection } from './liveTypes';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const fract=(v:number)=>v-Math.floor(v);
export const STAGE_MIST_MAX=8;

/** Local haze only: never amplify the audience fill or the global fog. */
export function stageMistCue(section:PerformanceSection|undefined,progress:number,energy:number,light:number,genre:string|null|undefined,quality:DemoQuality,enabled:boolean,explicitSmoke=0){
  if(!enabled||quality==='low'||![progress,energy,light,explicitSmoke].every(Number.isFinite))return {count:0,opacity:0,beam:1};
  const edge=smooth(progress/.18)*(1-smooth((progress-.82)/.18));
  const power=section==='intro' ? .85:section==='breakdown'?1:section==='chorus' ? .7:section==='solo' ? .6:section==='outro' ? .45:section==='verse' ? .18:0;
  const style=/jazz|folk|acoustic|classical|country/i.test(genre??'') ? .45:/metal|punk|hardcore/i.test(genre??'')?1:.8;
  const amount=clamp(Math.max(power*edge*clamp(energy)*style,explicitSmoke));
  return {count:amount>.001?(quality==='high'?STAGE_MIST_MAX:4):0,opacity:.085*amount*clamp(light),beam:1+.18*amount*clamp(light)};
}

/** Individual puffs drift slowly in the rear and wing lanes of the stage.
 * Their centres and dimensions are computed from the absolute replay clock. */
export function stageMistPuff(p:Pick<VenueProfile,'stageWidth'|'stageDepth'|'stageHeight'|'outdoor'>,seconds:number,index:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const life=9+index%3*2, u=fract((t+index*2.17)/life);
  const side=index%2===0?-1:1, row=Math.floor(index/2);
  const width=Math.min(4.6,p.stageWidth*.26),height=Math.min(.9,p.stageDepth*.18);
  const drift=side*(.34-.19*u)+Math.sin(u*Math.PI*2+row)*.035;
  const x=p.stageWidth*drift;
  const z=.65-p.stageDepth*(.82-.40*u+.025*row);
  const y=p.stageHeight+height*.5+.06;
  return {x,y,z,width:width*(.62+.38*u),height,alpha:smooth(u/.2)*(1-smooth((u-.7)/.3)),rotation:Math.sin(u*Math.PI*2+row)*.055};
}

/** Small procedural soft-edged texture, no network assets or canvas access. */
export function stageMistTexture(){
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1;
    const radial=Math.hypot(u,v);
    const noise=.76+.12*Math.sin(u*12+Math.cos(v*7)*2)+.12*Math.cos(v*15-u*4);
    const alpha=(1-smooth(radial))*clamp(noise);
    const i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*alpha);
  }
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat);tex.name='concert-stage-mist';tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

export function buildStageMist(scene:T.Scene,p:VenueProfile){
  const texture=stageMistTexture(),group=new T.Group();group.name='concert-stage-mist';group.visible=false;
  const sprites=Array.from({length:STAGE_MIST_MAX},(_,i)=>{
    const material=new T.SpriteMaterial({map:texture,color:'#637383',transparent:true,depthWrite:false,opacity:0,toneMapped:true});
    const sprite=new T.Sprite(material);sprite.name='stage-mist-puff-'+i;sprite.visible=false;group.add(sprite);return sprite;
  });
  scene.add(group);
  const tint=new T.Color();
  return (seconds:number,cue:ReturnType<typeof stageMistCue>,left:T.Color,right:T.Color)=>{
    group.visible=cue.count>0&&cue.opacity>.001;
    if(!group.visible)return;
    sprites.forEach((sprite,i)=>{
      sprite.visible=i<cue.count;
      if(!sprite.visible)return;
      const puff=stageMistPuff(p,seconds,i);
      sprite.position.set(puff.x,puff.y,puff.z);sprite.scale.set(puff.width,puff.height,1);
      sprite.material.rotation=puff.rotation;
      sprite.material.color.copy(tint.set('#768294').lerp(puff.x<0?left:right,.28).multiplyScalar(.62));
      sprite.material.opacity=cue.opacity*puff.alpha*(p.outdoor ? .7 : 1);
    });
  };
}
