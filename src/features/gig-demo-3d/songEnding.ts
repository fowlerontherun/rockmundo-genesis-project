import { smoothMotion } from './performanceMotion';

/** Fade the final note out; never restart playing motion during the release. */
export function songEndingPlayingGain(progress:number){
  if(!Number.isFinite(progress))return 0;
  return 1-smoothMotion(progress/.32);
}

export function songEndingPose(progress:number,phase:number,role:string,family:string|undefined,stationary:boolean,enabled:boolean){
  const neutral={bow:0,nod:0,wave:0,stickRaise:0};
  if(!enabled||![progress,phase].every(Number.isFinite))return neutral;
  // A small per-musician delay keeps the band coordinated but not robotic.
  const delay=.045*(.5+.5*Math.sin(phase));
  const p=progress-delay;
  const pulse=(start:number,end:number,fade:number)=>smoothMotion((p-start)/fade)*(1-smoothMotion((p-end+fade)/fade));
  const nod=pulse(.29,.86,.18);
  const salute=pulse(.38,.89,.16);
  const freeHand=!stationary&&role==='vocals'&&(!family||family==='voice');
  return {
    bow:nod*(stationary ? .035 : .075),
    nod:nod*.055,
    wave:freeHand?salute*.65:0,
    stickRaise:family==='kit'?salute*.55:0,
  };
}
