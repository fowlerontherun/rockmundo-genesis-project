import { describe, expect, it } from "vitest";
import { industryMultiplier, planIndustryActivity } from "./activityPolicy";
describe("adaptive NPC industry", () => {
  it.each([[0,1],[10,1],[11,.85],[25,.85],[26,.65],[50,.65],[51,.4],[100,.4],[101,.2],[250,.2],[251,.1]])("scales %i human players", (count, expected) => {
    expect(industryMultiplier(count)).toBe(expected);
  });
  it("never cancels existing commitments", () => {
    expect(planIndustryActivity(251,{gigs:30,singles:0,tours:2,albums:0})).toEqual({gigs:0,singles:2,tours:0,albums:0});
  });
  it("subtracts already planned events", () => {
    expect(planIndustryActivity(0,{gigs:100,singles:4,tours:2,albums:1})).toEqual({gigs:60,singles:20,tours:3,albums:2});
  });
  it("rejects invalid counts", () => {
    expect(() => industryMultiplier(-1)).toThrow();
    expect(() => industryMultiplier(NaN)).toThrow();
  });
});
