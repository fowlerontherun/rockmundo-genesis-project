import { ease } from './showMotion';

export function bowedInstrument(id:string){
  return /^(violin|viola|cello|upright_bass)$/.test(id);
}

/** Cosine strokes slow at either end and reverse without snapping. Keep
 * the bow hair contact inside the usable length, including reduced motion. */
export function bowPhrase(seconds:number,energy:number){
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const e=Number.isFinite(energy)?Math.max(0,Math.min(1,energy)):0;
  const phrase=t/2.4,step=Math.floor(phrase),f=phrase%1;
  const strings=[1,2,1,0,2,3,2,1];
  const crossing=ease((f-.82)/.18);
  const stringIndex=1+(strings[step%8]+(strings[(step+1)%8]-strings[step%8])*crossing-1)*e;
  const stroke=.5+.23*Math.sin(t*Math.PI)*e;
  const fingerClock=t*3, fingerStep=Math.floor(fingerClock),local=fingerClock%1;
  const fingers=[0,1,2,1,3,2,1,0];
  const finger=fingers[fingerStep%8];
  const press=ease(local/.18)*(1-ease((local-.68)/.32))*e;
  return {stroke,stringIndex,finger,press,neckOffset:.028*Math.sin(t*.8)*e};
}

export function bowContact(id:string,seconds:number,energy:number){
  const phrase=bowPhrase(seconds,energy);
  const upright=id==='cello'||id==='upright_bass';
  // A shorter usable bow span and a slightly higher string contact for
  // the larger upright models keep the frog nearer the player's arm.
  // The contact and the visible bow still share this same local trajectory.
  const length=id==='upright_bass' ? .64 : id==='cello' ? .56 : id==='viola' ? .56 : .52;
  const contactY=id==='upright_bass' ? .28 : id==='cello' ? .23 : -.06;
  const contactX=(phrase.stringIndex-1.5)*.019;
  const contactZ=.13-(contactY+.2)/1.27*.018;
  const neckY=(upright ? .53 : id==='viola' ? .64 : .72)+phrase.neckOffset;
  return {...phrase,length,contact:[contactX,contactY,contactZ] as const,neck:[contactX,neckY,.145] as const};
}
