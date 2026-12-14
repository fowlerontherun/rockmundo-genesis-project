import {describe,it,expect} from "vitest";
import {simulateNpcGig,type PerformanceInput} from "./gigPerformance";
const base:PerformanceInput={planId:"gig-1",capacity:1000,ticketsSold:800,skill:60,maxSkill:85,careerDays:1500,venueQuality:.8,fatigue:0};
describe("NPC gig simulation",()=>{
 it("returns deterministic outcomes on retry",()=>expect(simulateNpcGig(base)).toEqual(simulateNpcGig(base)));
 it("bounds attendance by tickets and capacity",()=>expect(simulateNpcGig(base).attendance).toBeLessThanOrEqual(800));
 it("rewards higher skill",()=>expect(simulateNpcGig({...base,skill:80}).quality).toBeGreaterThan(simulateNpcGig(base).quality));
 it("penalizes fatigue",()=>expect(simulateNpcGig({...base,fatigue:1}).quality).toBeLessThan(simulateNpcGig(base).quality));
 it("respects skill cap",()=>expect(simulateNpcGig({...base,skill:85}).skillGain).toBe(0));
 it("does not generate fans from empty venues",()=>expect(simulateNpcGig({...base,ticketsSold:0})).toMatchObject({attendance:0,engagement:0,fanGain:0,fameGain:0,skillGain:0}));
 it("rejects oversold events",()=>expect(()=>simulateNpcGig({...base,ticketsSold:1001})).toThrow());
});
