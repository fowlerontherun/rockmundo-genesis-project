import * as T from 'three';

/** Match the chosen finish without altering custom colour, artwork or geometry. */
export function instrumentFinish(finish:string){
  switch(finish){
    case 'finish-worn':return {roughness:.75,clearcoat:.08,clearcoatRoughness:.72};
    case 'finish-satin':return {roughness:.55,clearcoat:.24,clearcoatRoughness:.52};
    case 'finish-natural':return {roughness:.48,clearcoat:.32,clearcoatRoughness:.43};
    default:return {roughness:.24,clearcoat:.7,clearcoatRoughness:.23};
  }
}

export function equipmentBump(kind:'cabinet'|'cymbal'){
  const size=128,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size;
    const radius=Math.hypot(u-.5,v-.5);
    const grain=kind==='cabinet'
      ? Math.sin(u*Math.PI*64+Math.sin(v*Math.PI*32)*.65)*Math.cos(v*Math.PI*64)
      : Math.sin(radius*Math.PI*110)*.75+Math.sin(radius*Math.PI*42)*.25;
    const shade=Math.round(128+grain*30),i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=shade;data[i+3]=255;
  }
  const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
  texture.name='stage-'+kind+'-microdetail';
  texture.colorSpace=T.NoColorSpace;
  texture.wrapS=texture.wrapT=kind==='cabinet'?T.RepeatWrapping:T.ClampToEdgeWrapping;
  if(kind==='cabinet')texture.repeat.set(3,3);
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}
