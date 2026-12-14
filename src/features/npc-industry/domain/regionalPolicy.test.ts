import {describe,it,expect} from "vitest";
import {allocateRegionalBudget,advanceCareer,type CareerPhase} from "./regionalPolicy";
describe("regional NPC activity",()=>{
 it("fills underserved markets instead of busy ones",()=>expect(allocateRegionalBudget(10,[{countryCode:"GB",humanEvents:20,targetEvents:20,spareCapacity:10},{countryCode:"DE",humanEvents:2,targetEvents:20,spareCapacity:12}])).toEqual({DE:10,GB:0}));
 it("respects spare capacity and global budget",()=>{const result=allocateRegionalBudget(100,[{countryCode:"GB",humanEvents:0,targetEvents:20,spareCapacity:3},{countryCode:"DE",humanEvents:0,targetEvents:20,spareCapacity:2}]);expect(result).toEqual({DE:2,GB:3});});
 it("does not multiply a global budget",()=>{const result=allocateRegionalBudget(5,[{countryCode:"GB",humanEvents:0,targetEvents:20,spareCapacity:20},{countryCode:"DE",humanEvents:0,targetEvents:20,spareCapacity:20}]);expect(Object.values(result).reduce((a,b)=>a+b,0)).toBe(5);});
 it("rejects duplicate markets",()=>expect(()=>allocateRegionalBudget(1,[{countryCode:"GB",humanEvents:0,targetEvents:1,spareCapacity:1},{countryCode:"GB",humanEvents:0,targetEvents:1,spareCapacity:1}])).toThrow());
});
describe("NPC career progression",()=>{
 const now=Date.UTC(2026,11,14),state={phase:"resting" as CareerPhase,nextTransitionAt:now,enabled:true,rightsStatus:"approved",outstandingCommitments:0};
 it("moves through one phase",()=>expect(advanceCareer(state,now)).toEqual({...state,phase:"writing",nextTransitionAt:now+21*86400000}));
 it("does not advance during commitments",()=>{const s={...state,outstandingCommitments:1};expect(advanceCareer(s,now)).toEqual(s);});
 it("blocks disabled or unapproved artists",()=>{for(const s of [{...state,enabled:false},{...state,rightsStatus:"pending"}])expect(advanceCareer(s,now)).toEqual(s);});
 it("does not transition early",()=>expect(advanceCareer(state,now-1)).toEqual(state));
});
