import {describe,expect,it} from 'vitest';
import {actionCameraSubjects,frameActionSolo,type CameraSubject} from './actionCamera';

const subjects:CameraSubject[]=[
  {id:'guitar',role:'guitar',visible:true,position:[-2,1,-1],reservedRoute:true,partnerId:'bass'},
  {id:'bass',role:'bass',visible:true,position:[2,1,-1],reservedRoute:false},
  {id:'drums',role:'drums',visible:true,position:[0,1,-4],reservedRoute:false},
];
describe('action-aware concert cameras',()=>{
 it('reserves selected director shots for movement and includes the stationary partner',()=>{
  const at=(t:number)=>actionCameraSubjects(subjects,t,'chorus',null,true).map(s=>s.id);
  expect(at(8.99)).toEqual([]);
  expect(at(9)).toEqual(['guitar','bass']);
  expect(at(17.99)).toEqual(at(9));
  expect(at(18)).toEqual([]);
 });
 it('frames both sides of an exchange, selects the featured soloist, and ignores hidden subjects',()=>{
  const pair=subjects.map(s=>({...s,reservedRoute:s.id!=='drums',exchanging:s.id!=='drums'}));
  expect(actionCameraSubjects(pair,12,'verse',null,true).map(s=>s.id)).toEqual(['guitar','bass']);
  expect(actionCameraSubjects(pair,12,'solo','bass',true).map(s=>s.id)).toEqual(['bass']);
  expect(actionCameraSubjects(pair,12,'solo','drums',true)).toEqual([]);
  expect(actionCameraSubjects(pair,12,'verse',null,false)).toEqual([]);
  expect(actionCameraSubjects(pair.map(s=>({...s,visible:false})),12,'verse',null,true)).toEqual([]);
 });
 it('backs away on narrow screens and retains headroom during jumps',()=>{
  const normal=frameActionSolo([2,1,-2],1,1.6);
  const mobile=frameActionSolo([2,1,-2],1,.4);
  const jumping=frameActionSolo([2,1.6,-2],1,1.6);
  expect(mobile.position[2]).toBeGreaterThan(normal.position[2]);
  expect(normal.target[0]).toBe(2);
  expect(jumping.target[1]-normal.target[1]).toBeCloseTo(.25);
  expect(frameActionSolo([2,1,-2],1,1.6)).toEqual(normal);
 });
});
