import { describe, expect, it } from 'vitest';
import { guitarSweep, singerFlourishTarget, stageFlourish } from './stageFlourish';
import { performanceAccent } from './performanceAccents';

const sample = (t:number,role='guitar',phase=0,genre='Heavy Metal',enabled=true,section='chorus') =>
  stageFlourish(t,t,phase,.95,role,section,.5,genre,enabled);
describe('individual stage flourishes',()=>{
  it('alternates headbanging, a lifted step into a power stance and a sweeping strum',()=>{
    expect(sample(2.25).head).toBeGreaterThan(0);
    expect(sample(10.35).stepLift).toBeGreaterThan(0);
    expect(sample(11.4).stance).toBeGreaterThan(.1);
    expect(sample(11.4).stepLift).toBe(0);
    expect(sample(11.4).neckRaise).toBeGreaterThan(.15);
    expect(sample(20.46).windmill).toBeGreaterThan(.7);
    expect(sample(14).stance).toBe(0);
    expect(sample(20.46,'bass').windmill).toBe(0);
  });
  it('keeps the jump window separate and respects performance restrictions',()=>{
    for(const phase of [0,.5,2.3,5.2]) {
      for(let t=0;t<28;t+=.025) {
        const jump=performanceAccent(t,t,phase,.95,'guitar','chorus',.5,'Heavy Metal',true);
        const gesture=sample(t,'guitar',phase);
        if(jump.lift>0) expect(gesture.stance+gesture.windmill+gesture.neckRaise+gesture.head).toBe(0);
      }
    }
    expect(sample(20.46,'guitar',0,'Jazz').windmill).toBe(0);
    expect(sample(20.46,'guitar',0,'Heavy Metal',false).windmill).toBe(0);
    expect(sample(20.46,'guitar',0,'Heavy Metal',true,'release').windmill).toBe(0);
    expect(sample(11.4,'guitar',0)).toEqual(sample(11.4,'guitar',0));
    expect(sample(11.4,'guitar',1)).not.toEqual(sample(11.4,'guitar',0));
  });
  it('offers singer crowd gestures and staggered drum accents',()=>{
    expect(sample(2.25,'vocals',0,'Rock').singerKind).toBe('punch');
    expect(sample(11.4,'vocals',0,'Rock').singerKind).toBe('reach');
    expect(sample(20.46,'vocals',0,'Rock').singerKind).toBe('wave');
    expect(sample(5.8,'drums').drum).toBeGreaterThan(.8);
    expect(sample(2.25,'drums').drum).toBe(0);
    expect(singerFlourishTarget('punch',0)[1]).toBeGreaterThan(1.8);
    expect(singerFlourishTarget('reach',0)[2]).toBeGreaterThan(.5);
  });
  it('bounds the sweeping pick path and returns to the normal grip',()=>{
    expect(guitarSweep(0)).toEqual([0,-0,0]);
    for(const v of guitarSweep(1)) expect(v).toBeCloseTo(0);
    for(let t=0;t<=1;t+=.01) {
      const [x,y,z]=guitarSweep(t);
      expect(Math.abs(x)).toBeLessThanOrEqual(.17);
      expect(y).toBeGreaterThanOrEqual(-.16);
      expect(z).toBeGreaterThanOrEqual(0);
    }
  });
});


describe('grounded performance poses',()=>{
  it('lowers guitarists during solos with one forward step, then returns to normal',()=>{
    const at=(t:number)=>sample(t,'guitar',0,'Heavy Metal',true,'solo');
    expect(at(5.45).stepLift).toBeGreaterThan(0);
    expect(at(6.4).lowPose).toBeCloseTo(.15);
    expect(at(6.4).forwardStep).toBeCloseTo(.18);
    expect(at(6.4).stepLift).toBe(0);
    expect(at(7.4).stepLift).toBeGreaterThan(0);
    expect(at(8).lowPose+at(8).forwardStep+at(8).stepLift).toBe(0);
    expect(sample(6.4,'guitar',0,'Jazz',true,'solo').lowPose).toBe(0);
  });
  it('allows a vocalist lunge and bassist tap without airborne movement',()=>{
    const singer=sample(6.4,'vocals',0,'Rock');
    expect(singer.lowPose).toBeGreaterThan(.1);
    expect(singer.singerKind).toBe('reach');
    expect(singer.forwardStep).toBeGreaterThan(.1);
    const taps=Array.from({length:45},(_,i)=>sample(5.2+i*.05,'bass'));
    expect(taps.some(p=>p.toeTap>.02)).toBe(true);
    expect(taps.every(p=>p.toeTap>=0&&p.toeTap<=.034&&p.lowPose===0)).toBe(true);
    expect(sample(6.4,'vocals',0,'Heavy Metal',false).lowPose).toBe(0);
  });
});
