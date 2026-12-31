import * as T from 'three';

export type VenueHeightSampler=(x:number,y:number)=>number;
function linearMap(name:string,data:Uint8Array,size:number,repeat:readonly [number,number]){
  const map=new T.DataTexture(data,size,size,T.RGBAFormat);
  map.name=name;map.colorSpace=T.NoColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(...repeat);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
}

/** Height is normalized, with lower values representing recessed seams.
 * R/G/B = occlusion/roughness/metalness; roughness and metalness modulate
 * the authored material scalars rather than replacing them. */
export function createVenuePbrMaps(name:string,size:number,repeat:readonly [number,number],height:VenueHeightSampler,relief:number,metal:boolean,normal=true){
  const heights=new Float32Array(size*size);
  const sample=(x:number,y:number)=>heights[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const h=height(x,y);
    heights[y*size+x]=Number.isFinite(h)?Math.max(0,Math.min(1,h)):.5;
  }
  const orm=new Uint8Array(size*size*4),normals=normal?new Uint8Array(orm.length):null;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const h=sample(x,y),l=sample(x-1,y),r=sample(x+1,y),d=sample(x,y-1),u=sample(x,y+1);
    const recess=Math.max(0,(l+r+d+u)*.25-h);
    const i=(y*size+x)*4;
    orm[i]=Math.round(255*(1-.38*Math.min(1,recess*2)));
    orm[i+1]=Math.round(255*(.84+.16*(1-h)));
    orm[i+2]=metal?Math.round(255*(.72+.28*h)):0;
    orm[i+3]=255;
    if(normals){
      const nx=(l-r)*relief,ny=(d-u)*relief,n=Math.hypot(nx,ny,1);
      normals[i]=Math.round(127.5*(1+nx/n));normals[i+1]=Math.round(127.5*(1+ny/n));
      normals[i+2]=Math.round(127.5*(1+1/n));normals[i+3]=255;
    }
  }
  return {orm:linearMap(name+'-orm',orm,size,repeat),normal:normals?linearMap(name+'-normal',normals,size,repeat):null};
}

/** Three.js samples the packed channels separately; all references share a
 * single GPU texture. Existing authored channels always take precedence. */
export function applyVenuePbr(material:T.MeshStandardMaterial,maps:ReturnType<typeof createVenuePbrMaps>){
  if(!material.normalMap&&!material.bumpMap&&maps.normal)material.normalMap=maps.normal;
  else maps.normal?.dispose();
  const used=!material.aoMap||!material.roughnessMap||(!material.metalnessMap&&material.metalness>0);
  material.aoMap??=maps.orm;material.roughnessMap??=maps.orm;
  if(material.metalness>0)material.metalnessMap??=maps.orm;
  if(!used)maps.orm.dispose();
  material.userData.venuePbr=true;
  material.needsUpdate=true;
}

/** Shared fine grain for painted metal, cabinet coating and woven fabric.
 * No baked directional illumination or additional geometry. */
export function venueEquipmentMaterial(name:string,color:string,roughness:number,metalness:number,kind:'steel'|'cabinet'|'fabric'){
  const material=new T.MeshStandardMaterial({name,color,roughness,metalness});
  const maps=createVenuePbrMaps(name,64,[2,2],(x,y)=>{
    const grain=((x*17+y*29+x*y*3)%31)/31;
    return kind==='fabric' ? .5+.22*Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2):kind==='steel' ? .5+.18*Math.sin(x*Math.PI/4)+.05*grain:.45+.3*grain;
  },kind==='fabric' ? .65 : .35,metalness>0);
  applyVenuePbr(material,maps);material.aoMapIntensity=.45;
  return material;
}
