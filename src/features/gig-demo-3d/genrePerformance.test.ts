import {describe,expect,it} from 'vitest';
import {performanceStyle,genreTravelAllowed} from './genrePerformance';
import {planEnsembleRoutes,type EnsembleMember} from './ensembleTravel';
import {performanceAccent} from './performanceAccents';
import {stageFlourish} from './stageFlourish';

const members:EnsembleMember[]=[
  {id:'a',home:[-4,1,-1],role:'guitar',mobile:true,clearance:1.1},
  {id:'b',home:[4,1,-1],role:'vocals',mobile:true,clearance:1.1},
];
const bounds={minX:-7,maxX:7,minZ:-5,maxZ:5};
describe('genre-aware concert choreography',()=>{
  it.each([['Heavy Metal','metal'],['Pop Punk','punk'],['Britpop','indie'],['Synth Pop','pop'],['House','dance'],['Singer-songwriter','acoustic'],['Blues','jazz'],['Classic Rock','rock']])('classifies %s as %s',(genre,id)=>{
    expect(performanceStyle(genre).id).toBe(id);
  });
  it('respects fixed marks and differentiates roaming frequency and distance',()=>{
    const rock=performanceStyle('Rock'),indie=performanceStyle('Indie'),acoustic=performanceStyle('Acoustic');
    expect(genreTravelAllowed(indie,1)).toBe(false);
    expect(genreTravelAllowed(indie,2)).toBe(true);
    expect(planEnsembleRoutes(members,bounds,0,12,true,acoustic)).toEqual([]);
    expect(planEnsembleRoutes(members,bounds,1,12,true,indie)).toEqual([]);
    const full=planEnsembleRoutes(members,bounds,0,12,true,rock);
    const small=planEnsembleRoutes(members,bounds,0,12,true,indie);
    expect(full).toHaveLength(2);
    expect(small).toHaveLength(1);
    expect(Math.hypot(small[0].target[0]-small[0].member.home[0],small[0].target[2]-small[0].member.home[2])).toBeLessThan(Math.hypot(full[0].target[0]-full[0].member.home[0],full[0].target[2]-full[0].member.home[2]));
  });
  it('distinguishes vocalist gestures and restricts jumps to eligible styles',()=>{
    const singer=(genre:string)=>stageFlourish(2.25,2.25,0,.95,'vocals','chorus',.5,genre,true).singerKind;
    expect(singer('Metal')).toBe('punch');
    expect(singer('Punk')).toBe('reach');
    expect(singer('Pop')).toBe('wave');
    const jump=(genre:string)=>performanceAccent(.45,.45,0,.95,'guitar','chorus',.5,genre,true).lift;
    expect(jump('Punk')).toBeGreaterThan(0);
    expect(jump('Indie')).toBe(0);
    expect(jump('Acoustic')).toBe(0);
  });
});
