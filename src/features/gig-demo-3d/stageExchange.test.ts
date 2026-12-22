import {describe,expect,it} from 'vitest';
import {planStageExchange,sampleStageExchange} from './stageExchange';
import {planEnsembleRoutes,sampleEnsembleRoutes,type EnsembleMember} from './ensembleTravel';

const members:EnsembleMember[]=[
 {id:'guitar',home:[-2,1,-1],role:'guitar',mobile:true,clearance:1.1},
 {id:'bass',home:[2,1,-1],role:'bass',mobile:true,clearance:1.1},
 {id:'drums',home:[0,1,-6],role:'drums',mobile:false,clearance:2.1}
];
const bounds={minX:-7,maxX:7,minZ:-7,maxZ:5};
describe('paired stage exchanges',()=>{
 it('exchanges marks, stays separated throughout both semicircles and returns home',()=>{
  const plan=planStageExchange(members,bounds,2,12)!;
  expect(plan).toBeTruthy();
  const routes=planEnsembleRoutes(members,bounds,2,12,true);
  const hold=sampleEnsembleRoutes(routes,6,12);
  expect(hold.get('guitar')?.position).toEqual(members[1].home);
  expect(hold.get('bass')?.position).toEqual(members[0].home);
  expect(hold.get('guitar')?.exchanging).toBe(true);
  expect(hold.get('drums')).toBeUndefined();
  for(let t=0;t<=12;t+=.025){
   const a=sampleStageExchange(plan,plan.first,t,12), b=sampleStageExchange(plan,plan.second,t,12);
   expect(Math.hypot(a.position[0]-b.position[0],a.position[2]-b.position[2])).toBeCloseTo(4);
   expect(a.position[0]).toBeGreaterThanOrEqual(bounds.minX);
   expect(a.position[0]).toBeLessThanOrEqual(bounds.maxX);
   expect(a.position[2]).toBeGreaterThanOrEqual(bounds.minZ);
   expect(a.position[2]).toBeLessThanOrEqual(bounds.maxZ);
   expect(a.travelSpeed).toBeLessThan(3);
   expect(sampleStageExchange(plan,plan.first,t,12)).toEqual(a);
  }
  expect(sampleEnsembleRoutes(routes,12,12).get('guitar')?.position).toEqual(members[0].home);
 });
 it('rejects obstructed arcs, insufficient stage space and short song cycles',()=>{
  const monitor:EnsembleMember={id:'monitor',home:[0,1,1],role:'equipment',mobile:false,clearance:.7};
  expect(planStageExchange([...members,monitor],bounds,2,12)).toBeNull();
  expect(planStageExchange(members,{...bounds,maxZ:0},2,12)).toBeNull();
  expect(planStageExchange(members,bounds,2,8)).toBeNull();
  const fallback=sampleEnsembleRoutes(planEnsembleRoutes([...members,monitor],bounds,2,12,true),6,12);
  expect([...fallback.values()].every(v=>!v.exchanging)).toBe(true);
 });
});
