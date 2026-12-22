import { performanceStyle } from './genrePerformance';
/** Short, individual performance gestures. No accumulated transforms or random
 * state: the same replay timestamp always gives the same gesture. */
export type StageFlourish = {
  head: number; torso: number; neckRaise: number; windmill: number; arc: number;
  stance: number; stepLift: number; side: number; singer: number;
  singerKind: 'punch' | 'reach' | 'wave'; drum: number;
  lowPose: number; forwardStep: number; toeTap: number; torsoTurn:number; drumPhraseEnabled:boolean;
};
const smooth = (n:number) => { const t=Math.max(0,Math.min(1,n)); return t*t*(3-2*t); };
const window = (t:number,start:number,end:number,fade:number) =>
  smooth((t-start)/fade)*(1-smooth((t-(end-fade))/fade));
const neutral = ():StageFlourish => ({head:0,torso:0,neckRaise:0,windmill:0,arc:0,stance:0,stepLift:0,side:1,singer:0,singerKind:'reach',drum:0,lowPose:0,forwardStep:0,toeTap:0,torsoTurn:0,drumPhraseEnabled:false});

/** Conservative instrument-local sweep, not a full overhead arm rotation.
 * Starts/ends at the ordinary playing grip and stays in front of the body. */
export function guitarSweep(progress:number): [number,number,number] {
  const u=Math.max(0,Math.min(1,progress));
  const arc=Math.sin(Math.PI*u)**2;
  return [Math.sin(2*Math.PI*u)*.17, -.16*arc, .055*arc];
}

export function stageFlourish(seconds:number,rhythm:number,phase:number,energy:number,role:string,section:string,progress:number,genre:string|null|undefined,enabled:boolean):StageFlourish {
  if (!enabled || ![seconds,rhythm,phase,energy,progress].every(Number.isFinite)) return neutral();
  const out=neutral();
  const style=performanceStyle(genre);
  const label=(genre??'').toLowerCase(), quiet=style.id==='acoustic'||style.id==='jazz';
  const heavy=style.id==='metal'||style.id==='punk'||/hard rock/.test(label);
  const power=section==='chorus'||section==='solo'||section==='outro'?1:section==='breakdown' ? .85:section==='verse' ? .38:0;
  const amount=smooth((energy-.35)/.45)*power*smooth(progress/.1)*(1-smooth((progress-.88)/.12))*(quiet ? .25:style.gesture);
  // Same nine-second identity clock as stageJump. Reserve its first second
  // for takeoff/landing; flourishes cannot interrupt a jump or vice versa.
  const offset=((phase*1.71)%7+7)%7;
  const time=Math.max(0,seconds)+offset;
  const slot=Math.floor(time/9), clock=time%9, variant=(slot+Math.floor(Math.abs(phase)*7))%3;
  const cue=window(clock,1.1,4.7,.45)*amount;
  const beat=.5-.5*Math.cos(rhythm*Math.PI*(heavy?4:2)+phase);
  if (role==='guitar'||role==='bass') {
    if (variant===0) {
      out.head=cue*beat*(heavy ? .32:.17)*style.head;
      out.torso=cue*beat*(heavy ? .14:.075);
      out.torsoTurn=cue*Math.sin(clock*1.8+phase)*.16;
    } else if (variant===1) {
      const enter=smooth((clock-1.1)/.55);
      const leave=smooth((clock-4.15)/.55);
      out.side=slot%2===0?1:-1;
      out.stance=(enter-leave)*amount*.16;
      const step=clock<1.65?(clock-1.1)/.55:clock>4.15?(clock-4.15)/.55:-1;
      out.stepLift=step>=0&&step<=1?Math.sin(Math.PI*step)*.075*amount:0;
      out.torso=cue*.075;
      out.neckRaise=cue*(role==='bass' ? .11:.22);
    } else if (role==='guitar'&&!quiet&&section!=='verse') {
      out.arc=Math.max(0,Math.min(1,(clock-2.1)/.72));
      out.windmill=window(clock,2.1,2.82,.12)*amount;
      out.neckRaise=cue*.12;
    } else {
      out.head=cue*beat*.10;
    }
  } else if (role==='vocals') {
    out.singerKind=style.singer==='mixed'?(variant===0?'punch':variant===1?'reach':'wave'):style.singer;
    out.singer=cue*(out.singerKind==='punch'?(.4+.6*beat):1);
    out.arc=clock;
    out.torso=cue*.055;
    out.torsoTurn=cue*Math.sin(clock*1.4+phase)*.18;
  } else if (role==='drums') {
    out.drumPhraseEnabled=true;
    out.drum=window(clock,5.2,6.6,.22)*amount;
    out.head=cue*beat*.07*style.head;
  }
  // A separate late-cycle phrase leaves room for the original gestures and jumps.
  const low=window(clock,5.1,7.8,.75)*amount;
  const leadStep=smooth((clock-5.1)/.75)-smooth((clock-7.05)/.75);
  const liftPhase=clock<5.85?(clock-5.1)/.75:clock>7.05?(clock-7.05)/.75:-1;
  if (clock>=5.1 && clock<=7.8 && role==='guitar' && !quiet && (section==='solo'||section==='breakdown')) {
    out.lowPose=low*.15;
    out.side=slot%2===0?1:-1;
    out.forwardStep=leadStep*amount*.18;
    out.stepLift=liftPhase>=0&&liftPhase<=1?Math.sin(Math.PI*liftPhase)*.055*amount:0;
    out.torso=low*.12;
    out.neckRaise=low*.13;
  } else if (clock>=5.1 && clock<=7.8 && role==='vocals' && (section==='chorus'||section==='outro')) {
    out.lowPose=low*.13;
    out.side=slot%2===0?1:-1;
    out.forwardStep=leadStep*amount*.19;
    out.stepLift=liftPhase>=0&&liftPhase<=1?Math.sin(Math.PI*liftPhase)*.055*amount:0;
    out.torso=low*.13;
    if(low>0){out.singerKind=style.singer==='mixed'?'reach':style.singer;out.singer=low*.85;out.arc=clock;}
  } else if (role==='bass') {
    out.side=slot%2===0?1:-1;
    out.toeTap=low*Math.pow(beat,3)*.034;
  }
  return out;
}

export function singerFlourishTarget(kind:StageFlourish['singerKind'],clock:number):[number,number,number] {
  if(kind==='punch') return [.36,1.94,.23];
  if(kind==='wave') return [.43+.13*Math.sin(clock*8),1.80,.25];
  return [.57,1.34,.62];
}
