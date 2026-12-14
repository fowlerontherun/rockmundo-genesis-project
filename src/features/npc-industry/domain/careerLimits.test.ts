import {describe,it,expect} from "vitest";
import {careerLimitsAt,cappedSkill} from "./careerLimits";
const day=86400000;
const artist={careerStartedAt:0,maxCareerDays:1000,maxSkill:85,currentSkill:80,tourFrequencyDays:100,lastTourAt:null,retiredAt:null};
describe("NPC career limits",()=>{
 it("caps skill",()=>expect(cappedSkill(artist,20)).toBe(85));
 it("slows tours with age",()=>expect([0,500,750,900].map(d=>careerLimitsAt(artist,d*day).tourIntervalDays)).toEqual([100,200,300,400]));
 it("checks last tour",()=>expect(careerLimitsAt({...artist,lastTourAt:500*day},600*day).canTour).toBe(false));
 it("stops new activity at career limit",()=>expect(careerLimitsAt(artist,1000*day)).toMatchObject({canPlan:false,canTour:false,shouldRetire:true}));
 it("honours existing commitments",()=>expect(careerLimitsAt(artist,1000*day,1)).toMatchObject({canPlan:false,shouldRetire:false}));
 it("never reactivates retired artists",()=>expect(careerLimitsAt({...artist,retiredAt:100*day},200*day).canPlan).toBe(false));
});
