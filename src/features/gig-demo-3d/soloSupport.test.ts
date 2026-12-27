import {describe,expect,it} from 'vitest';
import {soloSupportCue,soloSupportPose,type SoloSupportMember} from './soloSupport';

const soloist:SoloSupportMember={id:'solo',position:[0,0,0],available:true};
const a:SoloSupportMember={id:'a',position:[2,0,-1],available:true};
const b:SoloSupportMember={id:'b',position:[-2,0,-1],available:true};
const members=[soloist,b,a];
describe('solo bandmate acknowledgements',()=>{
  it('selects one eligible supporter at a time in stable rotating order',()=>{
    expect(soloSupportCue(soloist,members,1.5,.5,1,true)?.id).toBe('a');
    expect(soloSupportCue(soloist,members,6,.5,1,true)?.id).toBe('b');
    expect(soloSupportCue(soloist,[...members].reverse(),6,.5,1,true)).toEqual(soloSupportCue(soloist,members,6,.5,1,true));
    expect(soloSupportCue(soloist,members,3.8,.5,1,true)).toBeNull();
  });
  it('excludes unavailable, distant, too close or differently elevated performers',()=>{
    const unavailable=[soloist,{...a,available:false},{...b,position:[7,0,0]},{...a,id:'near',position:[.5,0,0]},{...b,id:'raised',position:[2,.5,0]}];
    expect(soloSupportCue(soloist,unavailable,1.5,.5,1,true)).toBeNull();
    expect(soloSupportCue({...soloist,available:false},members,1.5,.5,1,true)).toBeNull();
    expect(soloSupportCue(soloist,members,1.5,.5,1,false)).toBeNull();
    expect(soloSupportCue(soloist,members,1.5,.5,.2,true)).toBeNull();
    expect(soloSupportCue(soloist,members,1.5,0,1,true)).toBeNull();
    expect(soloSupportCue(soloist,members,1.5,1,1,true)).toBeNull();
  });
  it('limits the nod and never directs the free arm across the microphone side',()=>{
    const toward=soloSupportPose(.125,1,2,1);
    expect(toward.nod).toBeCloseTo(.11);
    expect(toward.arm).toBe(1);
    expect(toward.target[0]).toBeCloseTo(.5);
    expect(soloSupportPose(.125,1,-2,1).arm).toBe(0);
    expect(soloSupportPose(.125,1,2,-1).arm).toBe(0);
    expect(soloSupportPose(.125,0,2,1).nod).toBe(0);
    expect(soloSupportPose(NaN,1,2,1).arm).toBe(0);
    for(let t=0;t<5;t+=.025)expect(soloSupportPose(t,1,1,1).nod).toBeLessThanOrEqual(.11+1e-9);
  });
});
