import {describe,it,expect} from "vitest";
import {npcFatigue} from "./fatigue";
const e={id:"a",endsAt:"2026-12-14T22:00:00Z",durationMinutes:120,travelHours:0};
const base={asOf:e.endsAt,careerFraction:0,events:[e]};
describe("NPC fatigue",()=>{
 it("starts rested",()=>expect(npcFatigue({...base,events:[]}).fatigue).toBe(0));
 it("recovers with rest",()=>expect(npcFatigue({...base,asOf:"2026-12-16T22:00:00Z"}).fatigue).toBe(0));
 it("older artists fatigue more quickly",()=>expect(npcFatigue({...base,careerFraction:1}).fatigue).toBeGreaterThan(npcFatigue(base).fatigue));
 it("travel increases fatigue",()=>expect(npcFatigue({...base,events:[{...e,travelHours:10}]}).fatigue).toBeGreaterThan(npcFatigue(base).fatigue));
 it("rejects duplicate activity",()=>expect(()=>npcFatigue({...base,events:[e,e]})).toThrow());
 it("rejects future activity",()=>expect(()=>npcFatigue({...base,asOf:"2026-12-14T20:00:00Z"})).toThrow());
 it("bounds extreme workload",()=>expect(npcFatigue({...base,careerFraction:1,events:[{...e,durationMinutes:480,travelHours:48}]})).toMatchObject({fatigue:1,readyForGig:false}));
});
