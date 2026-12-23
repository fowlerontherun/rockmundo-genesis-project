import {describe,expect,it} from 'vitest';
import {headbangAngle,headbangVertex} from './crowdHeadbang';

describe('crowd head articulation',()=>{
  it('varies between activity and rest without accumulating frame state',()=>{
    const poses=Array.from({length:200},(_,i)=>headbangAngle(i*.1,1));
    expect(poses.some(a=>a>.15)).toBe(true);
    expect(poses.some(a=>a===0)).toBe(true);
    expect(poses.every(a=>Math.abs(a)<=.275+1e-9)).toBe(true);
    expect(headbangAngle(3,0)).toBe(0);
    expect(headbangAngle(NaN,1)).toBe(0);
    expect(headbangAngle(3,.7)).toBe(headbangAngle(3,.7));
  });
  it('rotates the head around the neck but leaves feet and arm vertices in place',()=>{
    const head=[0,1.7,.02] as const;
    const rotated=headbangVertex(head,head,.25);
    expect(rotated[2]).toBeGreaterThan(head[2]);
    expect(Math.hypot(rotated[1]-1.44,rotated[2])).toBeCloseTo(Math.hypot(head[1]-1.44,head[2]));
    for(const point of [[0,.05,.1],[.3,1.72,.1],[0,1.3,0]] as const){
      const result=headbangVertex(point,point,.25);
      expect(result[0]).toBeCloseTo(point[0]);expect(result[1]).toBeCloseTo(point[1]);expect(result[2]).toBeCloseTo(point[2]);
    }
    expect(headbangVertex(head,head,0)).toEqual([...head]);
  });
});
