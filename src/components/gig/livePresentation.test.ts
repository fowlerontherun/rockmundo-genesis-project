import { describe, expect, it } from "vitest";
import { liveWorkspaceCounts, matchesVenue, sortVenueCapacity, knownGigNumber, summarizeGigRatings } from "./livePresentation";

describe("live workspace presentation", () => {
  it("only aggregates known performance ratings and preserves genuine zero", () => {
    expect(summarizeGigRatings([0, 20])).toEqual({total:20, average:10});
    expect(summarizeGigRatings([20, null])).toEqual({total:null, average:null});
    expect(summarizeGigRatings([])).toEqual({total:null, average:null});
  });
  it("counts expired live gigs as processing rather than live", () => {
    const now = Date.parse("2026-12-21T14:00:00Z");
    const gigs = [{status:"scheduled"},{status:"confirmed"},{status:"in_progress",scheduled_end:"2026-12-21T15:00:00Z"},{status:"in_progress",scheduled_end:"2026-12-21T13:00:00Z"},{status:"ready_for_completion"},{status:"completed",result_ready_at:"2026-12-21T12:00:00Z"},{status:"cancelled"},{status:"failed"}];
    expect(liveWorkspaceCounts(gigs, now).map(m=>m.value)).toEqual([2,1,2]);
    expect(liveWorkspaceCounts(null, now).map(m=>m.value)).toEqual([null,null,null]);
  });
  it("searches actual venue and location fields", () => {
    const venue = {name:"The Forum", venue_type:"concert_hall", cities:{name:"Bath",country:"UK"}};
    expect(matchesVenue(venue," bath ")).toBe(true);
    expect(matchesVenue(venue,"concert hall")).toBe(true);
    expect(matchesVenue(venue,"London")).toBe(false);
  });
  it("sorts capacity without mutation or substituting unknown capacity for zero", () => {
    const venues = [{capacity:200},{capacity:null},{capacity:100},{capacity:0}];
    expect(sortVenueCapacity(venues,true).map(v=>v.capacity)).toEqual([0,100,200,null]);
    expect(sortVenueCapacity(venues,false).map(v=>v.capacity)).toEqual([200,100,0,null]);
    expect(venues[0].capacity).toBe(200);
    expect(knownGigNumber(0)).toBe(true);
    expect(knownGigNumber(null)).toBe(false);
    expect(knownGigNumber(NaN)).toBe(false);
  });
});
