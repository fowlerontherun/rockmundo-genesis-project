import {describe,it,expect} from "vitest";
import {dryRunPlanner,type Candidate} from "./dryRunPlanner";
const now=Date.UTC(2026,11,14);
const artists:Candidate[]=Array.from({length:200},(_,i)=>({id:String(i),enabled:true,rightsStatus:"approved",career:i%2?"recording":"touring",nextActivityAt:null}));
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
