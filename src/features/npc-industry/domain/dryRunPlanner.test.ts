import {describe,it,expect} from "vitest";
import {dryRunPlanner,type Candidate} from "./dryRunPlanner";
const now=Date.UTC(2026,11,14);
const artists:Candidate[]=Array.from({length:200},(_,i)=>({id:String(i),enabled:true,rightsStatus:"approved",career:i%2?"recording":"touring",nextActivityAt:null,careerStartedAt:now-365*86400000,maxCareerDays:10950,maxSkill:85,currentSkill:70,tourFrequencyDays:180,lastTourAt:null,retiredAt:null}));
const input={now,weekStart:now,snapshot:{capturedAt:now,active24h:0,active7d:0,active30d:0,verified:true},artists,existing:[]};
describe("NPC planning preview",()=>{
 it("blocks unverified telemetry",()=>expect(dryRunPlanner({...input,snapshot:{...input.snapshot,verified:false}}).plans).toEqual([]));
 it("blocks stale telemetry",()=>expect(dryRunPlanner({...input,snapshot:{...input.snapshot,capturedAt:now-86400001}}).plans).toEqual([]));
 it("is deterministic and does not duplicate artists",()=>{const a=dryRunPlanner(input).plans;expect(a.length).toBeGreaterThan(0);expect(new Set(a.map(p=>p.artistId)).size).toBe(a.length);expect(dryRunPlanner(input).plans).toEqual(a);});
 it("preserves previously planned artists",()=>{const first=dryRunPlanner(input).plans;const next=dryRunPlanner({...input,existing:first}).plans;expect(next.every(p=>!first.some(x=>x.artistId===p.artistId))).toBe(true);});
 it("reduces plans as human activity increases",()=>expect(dryRunPlanner({...input,snapshot:{...input.snapshot,active24h:300,active7d:300,active30d:300}}).plans.length).toBeLessThan(dryRunPlanner(input).plans.length));
 it("excludes disabled or unapproved artists",()=>expect(dryRunPlanner({...input,artists:[{...artists[0],enabled:false},{...artists[1],rightsStatus:"pending"}]}).plans).toEqual([]));
 it("respects cooldown beyond week",()=>expect(dryRunPlanner({...input,artists:[{...artists[0],nextActivityAt:now+7*86400000}]}).plans).toEqual([]));
});

describe("career-aware planning",()=>{
 it("excludes retired artists",()=>expect(dryRunPlanner({...input,artists:[{...artists[0],retiredAt:now-1}]}).plans).toEqual([]));
 it("checks career deadline on the scheduled date",()=>expect(dryRunPlanner({...input,artists:[{...artists[0],careerStartedAt:now-999*86400000,maxCareerDays:1000,nextActivityAt:now+86400000}]}).plans).toEqual([]));
 it("blocks veteran tours during extended cooldown",()=>{const a={...artists[0],careerStartedAt:now-900*86400000,maxCareerDays:1000,tourFrequencyDays:100,lastTourAt:now-200*86400000};expect(dryRunPlanner({...input,artists:[a]}).plans.some(p=>p.kind==="tours")).toBe(false);});
});
