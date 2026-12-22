import { describe, expect, it } from 'vitest';
import { stageGait, stagePivotFoot, stageRoam, stageRoamTarget, stageSegmentClear, sampleStageTravel, type StagePoint } from './stageLocomotion';

const home: StagePoint = [0,1,0];
const bounds = { minX:-6, maxX:6, minZ:-5, maxZ:5 };
describe('directional stage locomotion', () => {
  it('chooses destinations on multiple axes and checks entire routes', () => {
    const targets = Array.from({length:8},(_,i)=>stageRoamTarget(home,bounds,[],i,'vocals',true)!);
    expect(targets.some(p=>p[0]>2)).toBe(true);
    expect(targets.some(p=>p[0]<-2)).toBe(true);
    expect(targets.some(p=>p[2]>2)).toBe(true);
    expect(targets.some(p=>p[2]<-2)).toBe(true);
    const obstacles = [{position:[0,1,2] as StagePoint,clearance:1.1}];
    expect(stageSegmentClear(home,[0,1,4],obstacles)).toBe(false);
    const alternate = stageRoamTarget(home,bounds,obstacles,0,'vocals',true)!;
    expect(stageSegmentClear(home,alternate,obstacles)).toBe(true);
  });
  it('turns before travelling and faces forward again on arrival', () => {
    const target: StagePoint = [4,1,0];
    const turn = sampleStageTravel(home,target,.25,4);
    expect(turn.position).toEqual(home);
    expect(turn.travelYaw).toBeGreaterThan(0);
    const moving = sampleStageTravel(home,target,2,4);
    expect(moving.walking).toBe(true);
    expect(moving.travelYaw).toBeCloseTo(Math.PI/2);
    expect(moving.running).toBe(true);
    expect(sampleStageTravel(home,target,4,4).position).toEqual(target);
    expect(sampleStageTravel(home,target,4,4).travelYaw).toBe(0);
    expect(sampleStageTravel(home,[0,1,-4],2,4).travelYaw).toBeCloseTo(Math.PI);
    expect(sampleStageTravel(home,[0,1,1],2,4).running).toBe(false);
  });
  it('completes bounded excursions and reproduces positions on seek', () => {
    const target = stageRoamTarget(home,bounds,[],3,'guitar',true)!;
    expect(stageRoam(home,target,5).position).toEqual(target);
    expect(stageRoam(home,target,11).position).toEqual(home);
    const samples = Array.from({length:120},(_,i)=>stageRoam(home,target,i/10));
    expect(samples.every(s=>s.position[0]>=bounds.minX && s.position[0]<=bounds.maxX && s.position[2]>=bounds.minZ && s.position[2]<=bounds.maxZ)).toBe(true);
    expect(stageRoam(home,target,2.3)).toEqual(samples[23]);
    expect(stageRoam(home,target,5.9,6).position).toEqual(home);
  });
  it('uses distance to hold a planted foot and increases lift when running', () => {
    const a = stageGait(.45,1,1), b = stageGait(.55,1,1);
    expect(a.lift).toBe(0);
    expect(b.z-a.z).toBeCloseTo(-.1);
    expect(stageGait(.195,2.3,1).lift).toBeGreaterThan(stageGait(.195,1,1).lift);
    expect(stageGait(.195,0,1).lift).toBe(0);
    expect(stageGait(.195,1,-1).lift).toBe(0);
  });
});


describe('stepped pivots and spins',()=>{
  it('keeps feet grounded at endpoints, alternates lift and holds contact during the other foot swing',()=>{
    const pose={fromYaw:0,toYaw:Math.PI*2,progress:0};
    const a=stagePivotFoot(pose,1,.2);
    expect(a.x).toBeCloseTo(.2);
    expect(a.lift).toBeCloseTo(0);
    expect(stagePivotFoot({...pose,progress:.0625},1,.2).lift).toBeGreaterThan(.04);
    expect(stagePivotFoot({...pose,progress:.0625},-1,.2).lift).toBe(0);
    expect(stagePivotFoot({...pose,progress:.1875},-1,.2).lift).toBeGreaterThan(.04);
    const end=stagePivotFoot({...pose,progress:1},1,.2);
    expect(end.x).toBeCloseTo(.2);
    expect(end.z).toBeCloseTo(0);
    expect(end.lift).toBeCloseTo(0);
  });
  it('turns at departure and arrival, and rotates without translating during an optional hold',()=>{
    const home:[number,number,number]=[0,0,0],target:[number,number,number]=[3,0,0];
    expect(sampleStageTravel(home,target,.25,4).turn).toBeDefined();
    expect(sampleStageTravel(home,target,2,4).turn).toBeUndefined();
    const spin=stageRoam(home,target,5.5,12,true);
    expect(spin.position).toEqual(target);
    expect(spin.travelYaw).toBeCloseTo(Math.PI);
    expect(spin.walking).toBe(false);
    expect(spin.turn?.toYaw).toBeCloseTo(2*Math.PI);
    expect(stageRoam(home,target,5.5,12,false).travelYaw).toBe(0);
  });
});
