import { describe, expect, it } from "vitest";
import { groupFestivalSlots, provisionalStageLabel } from "./festivalV2Presentation";
describe("festival V2 timetable presentation", () => {
  it("distinguishes unassigned, unavailable and inactive stages", () => {
    const stages = [{id:"a",name:"Main",active:true},{id:"b",name:"Second",active:false}];
    expect(provisionalStageLabel(stages,"a")).toBe("Main");
    expect(provisionalStageLabel(stages,"b")).toBe("Second (inactive)");
    expect(provisionalStageLabel(stages,"c")).toBe("Stage unavailable");
    expect(provisionalStageLabel(stages,null)).toBe("Not assigned");
  });
  it("groups the existing ordered slots by edition day and stage without changing timestamps", () => {
    const a = {id:"a",festivalDate:"2026-12-21",stageName:"Main",startsAt:"2026-12-21T22:00:00Z"};
    const b = {id:"b",festivalDate:"2026-12-21",stageName:" main ",startsAt:"2026-12-21T23:00:00Z"};
    const c = {id:"c",festivalDate:"2026-12-22",stageName:"Main",startsAt:"2026-12-22T22:00:00Z"};
    const rows = [a,b,c];
    expect(groupFestivalSlots(rows)).toEqual([{day:"2026-12-21",stages:[{stage:"Main",slots:[a,b]}]},{day:"2026-12-22",stages:[{stage:"Main",slots:[c]}]}]);
    expect(rows).toEqual([a,b,c]);
  });
  it("does not invent a missing stage or date", () => {
    const a = {id:"a",festivalDate:null,stageName:null};
    expect(groupFestivalSlots([a])).toEqual([{day:"",stages:[{stage:"",slots:[a]}]}]);
    expect(groupFestivalSlots([])).toEqual([]);
  });
});
