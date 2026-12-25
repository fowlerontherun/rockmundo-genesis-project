import { ease } from './showMotion';
import { windBreath } from './windPhrasing';

export function windPosture(id:string,family:string|undefined,seconds:number,energy:number,progress:number,enabled:boolean){
  const neutral={chest:0,head:0,withdraw:0,follow:0};
  if(!enabled||id==='ewi'||!['brass','reed','flute'].includes(family??'')||![seconds,energy,progress].every(Number.isFinite))return neutral;
  const strength=Math.max(0,Math.min(1,energy))*ease(progress/.12)*(1-ease((progress-.88)/.12));
  if(strength<=0)return neutral;
  const breath=windBreath(seconds)*strength;
  const heavy=/^(tuba|euphonium|sousaphone|french_horn|bari_sax|bassoon)$/.test(id);
  const transverse=family==='flute';
  return {
    chest:breath*(heavy ? .012 : transverse ? .016 : .024),
    head:breath*(transverse ? .012 : .023),
    withdraw:breath*(heavy ? .009 : transverse ? .012 : .018),
    follow:strength*(heavy ? .45 : .85),
  };
}

/** Follow the calibrated head-relative mouthpiece mark, not a guessed lip
 * location. Bound translation in normalized avatar space to protect reach. */
export function windFollowOffset(dx:number,dy:number,dz:number,follow:number,withdraw:number):[number,number,number]{
  if(![dx,dy,dz,follow,withdraw].every(Number.isFinite)||follow<=0)return [0,0,0];
  const weight=Math.min(1,follow);
  const x=dx*weight,y=dy*weight,z=dz*weight+Math.max(0,Math.min(.018,withdraw));
  const scale=Math.min(1,.085/Math.max(.085,Math.hypot(x,y,z)));
  return [x*scale,y*scale,z*scale];
}
