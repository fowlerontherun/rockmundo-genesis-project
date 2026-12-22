import { describe, expect, it } from 'vitest';
import { ensembleRoutesClear, planEnsembleRoutes, sampleEnsembleRoutes, type EnsembleMember } from './ensembleTravel';

const members:EnsembleMember[]=[
  {id:'left',home:[-4,1,-1],role:'guitar',mobile:true,clearance:1.1},
  {id:'right',home:[4,1,-1],role:'vocals',mobile:true,clearance:1.1},
  {id:'kit',home:[0,1,-4],role:'drums',mobile:false,clearance:2.1},
];
const bounds={minX:-7,maxX:7,minZ:-5,maxZ:5};
describe('ensemble stage motion',()=>{
  it('reserves whole non-crossing routes including their returns',()=>{
    expect(ensembleRoutesClear([-2,1,-2],[2,1,2],[-2,1,2],[2,1,-2],1.45)).toBe(false);
    expect(ensembleRoutesClear([-2,1,-2],[-2,1,2],[2,1,-2],[2,1,2],1.45)).toBe(true);
    expect(ensembleRoutesClear([0,1,0],[2,1,0],[1,1,0],[3,1,0],1.45)).toBe(false);
  });
  it('allows simultaneous staggered travel on a large deck and keeps the drummer fixed',()=>{
    const routes=planEnsembleRoutes(members,bounds,0,12,true);
    expect(routes).toHaveLength(2);
    expect(routes.every(r=>r.member.id!=='kit')).toBe(true);
    expect(routes[1].delay).toBeGreaterThan(routes[0].delay);
    const at=sampleEnsembleRoutes(routes,2.5,12);
    expect([...at.values()].filter(p=>p.walking)).toHaveLength(2);
    for(let t=0;t<12;t+=.05){
      const state=sampleEnsembleRoutes(routes,t,12);
      const a=state.get('left')!.position,b=state.get('right')!.position;
      expect(Math.hypot(a[0]-b[0],a[2]-b[2])).toBeGreaterThanOrEqual(1.45);
      expect(sampleEnsembleRoutes(routes,t,12)).toEqual(state);
    }
    const end=sampleEnsembleRoutes(routes,11.9,12);
    expect(end.get('left')!.position).toEqual(members[0].home);
    expect(end.get('right')!.position).toEqual(members[1].home);
  });
  it('keeps compact stages single-roamer and reserves a stationary partner during approach',()=>{
    const compact:EnsembleMember[]=[
      {id:'a',home:[-2,1,0],role:'guitar',mobile:true,clearance:1.1},
      {id:'b',home:[2,1,0],role:'vocals',mobile:true,clearance:1.1},
    ];
    const routes=planEnsembleRoutes(compact,{minX:-3.5,maxX:3.5,minZ:-2,maxZ:2},1,12,true);
    expect(routes).toHaveLength(1);
    expect(routes[0].partnerId).toBe('a');
    expect(sampleEnsembleRoutes(routes,5.5,12).get('b')?.partnerBlend).toBe(1);
    expect(sampleEnsembleRoutes(routes,2,12).get('b')?.partnerBlend).toBe(0);
  });
});
