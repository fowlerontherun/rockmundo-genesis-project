import {describe,it,expect} from "vitest";
import {planNpcTour,type TourInput} from "./tourPlanner";
const now="2026-12-14T00:00:00Z";
const slot=(cityId:string,countryCode:string,startsAt:string)=>({venueId:cityId,cityId,countryCode,startsAt,capacity:600,available:true,playerDemand:false,weeklySlots:14,weeklyNpcBookings:0});
const base:TourInput={now,artist:{careerStartedAt:Date.parse("2025-01-01"),maxCareerDays:10000,maxSkill:85,currentSkill:50,tourFrequencyDays:180,lastTourAt:null,retiredAt:null},fame:5000,originCity:"a",markets:[{countryCode:"GB",fans:10000,popularity:1},{countryCode:"FR",fans:10000,popularity:1}],slots:[slot("a","GB","2026-12-17T20:00:00Z"),slot("b","FR","2026-12-20T20:00:00Z")],travel:[{from:"a",to:"b",hours:5}],dates:2,consecutiveGigs:1,restDays:1,history:[],maxGigBudget:2};
describe("NPC tour planning",()=>{
 it("constructs a complete multi-country tour",()=>expect(planNpcTour(base)?.countries).toEqual(["GB","FR"]));
 it("requires a known travel route",()=>expect(planNpcTour({...base,travel:[]})).toBeNull());
 it("protects player demand",()=>expect(planNpcTour({...base,slots:[base.slots[0],{...base.slots[1],playerDemand:true}]})).toBeNull());
 it("counts tour dates against gig budget",()=>expect(planNpcTour({...base,maxGigBudget:1})).toBeNull());
 it("respects tour cooldown",()=>expect(planNpcTour({...base,artist:{...base.artist,lastTourAt:Date.parse(now)}})).toBeNull());
 it("requires rest days after consecutive gigs",()=>expect(planNpcTour({...base,restDays:4})).toBeNull());
 it("rejects tours extending beyond career expiry",()=>expect(planNpcTour({...base,artist:{...base.artist,careerStartedAt:Date.parse(now),maxCareerDays:5}})).toBeNull());
});
