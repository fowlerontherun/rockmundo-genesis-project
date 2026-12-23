import {describe,expect,it} from 'vitest';
import {planCrowdNeighbours,neighbourCheer,type NeighbourPair} from './crowdNeighbours';

const a={rank:0,x:0,z:3},b={rank:1,x:.82,z:3.1};
const pair:NeighbourPair={a,b,offset:0};
describe('nearby concert fan interactions',()=>{
  it('pairs adjacent fans deterministically without assigning a fan twice',()=>{
    const fans=[a,b,{rank:2,x:1.64,z:3},{rank:3,x:2.46,z:3},{rank:4,x:0,z:5}];
    const pairs=planCrowdNeighbours(fans);
    expect(pairs).toEqual(planCrowdNeighbours([...fans].reverse()));
    expect(pairs).toHaveLength(2);
    const ranks=pairs.flatMap(p=>[p.a.rank,p.b.rank]);
    expect(new Set(ranks).size).toBe(ranks.length);
    expect(ranks).not.toContain(4);
    expect(planCrowdNeighbours([{rank:0,x:0,z:0},{rank:1,x:.8,z:1}])).toEqual([]);
  });
  it('turns neighbours towards each other with a staggered reply',()=>{
    expect(neighbourCheer(pair,0,3.1,1,2,true)).not.toBeNull();
    expect(neighbourCheer(pair,1,3.1,1,2,true)).toBeNull();
    const left=neighbourCheer(pair,0,4.2,1,2,true)!;
    const right=neighbourCheer(pair,1,4.2,1,2,true)!;
    expect(left.yaw).toBeLessThan(0);
    expect(right.yaw).toBeGreaterThan(0);
    expect(left.cheer).toBeGreaterThan(0);
    expect(right.cheer).toBeGreaterThan(0);
    expect(neighbourCheer(pair,0,4.2,1,2,true)).toEqual(left);
    expect(neighbourCheer(pair,0,23.1,1,2,true)).toBeNull();
    expect(neighbourCheer(pair,1,23.1,1,2,true)).not.toBeNull();
  });
  it('respects attendance, low energy and motion exclusions',()=>{
    expect(neighbourCheer(pair,0,4.2,1,1,true)).toBeNull();
    expect(neighbourCheer(pair,0,4.2,.2,2,true)).toBeNull();
    expect(neighbourCheer(pair,0,4.2,1,2,false)).toBeNull();
    expect(neighbourCheer(pair,0,6,1,2,true)).toBeNull();
    expect(neighbourCheer(pair,7,4.2,1,2,true)).toBeNull();
    for(let t=0;t<40;t+=.05)for(const rank of [0,1]){
      const cue=neighbourCheer(pair,rank,t,1,2,true);
      if(!cue)continue;
      expect(Math.abs(cue.yaw)).toBeLessThanOrEqual(.37);
      expect(cue.lift).toBeLessThanOrEqual(.045);
      expect(cue.cheer).toBeLessThanOrEqual(1);
    }
  });
});
