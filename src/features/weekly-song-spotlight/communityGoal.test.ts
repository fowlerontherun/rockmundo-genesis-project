import { describe, expect, it } from "vitest";
import { communityGoalIsCurrent, communityGoalKey, communityGoalReached, goalPercent, isCommunityGoal } from "./communityGoal";

const goal = { week_start: "2026-11-30", ends_at: "2026-12-07", songwriters: 1, supporters: 0, songwriter_target: 3, supporter_target: 3 };

describe("weekly community goal", () => {
  it("accepts only valid week boundaries and counts", () => {
    expect(isCommunityGoal(goal)).toBe(true);
    expect(isCommunityGoal({ ...goal, week_start: "2026-11-29" })).toBe(false);
    expect(isCommunityGoal({ ...goal, ends_at: "2026-12-08" })).toBe(false);
    expect(isCommunityGoal({ ...goal, supporters: -1 })).toBe(false);
    expect(isCommunityGoal({ ...goal, songwriters: 1.5 })).toBe(false);
    expect(isCommunityGoal({ ...goal, supporter_target: 0 })).toBe(false);
    expect(isCommunityGoal(null)).toBe(false);
  });
  it("does not show stale progress after Monday midnight UTC", () => {
    expect(communityGoalIsCurrent(goal, Date.parse("2026-11-29T23:59:59Z"))).toBe(false);
    expect(communityGoalIsCurrent(goal, Date.parse("2026-11-30T00:00:00Z"))).toBe(true);
    expect(communityGoalIsCurrent(goal, Date.parse("2026-12-06T23:59:59Z"))).toBe(true);
    expect(communityGoalIsCurrent(goal, Date.parse("2026-12-07T00:00:00Z"))).toBe(false);
  });
  it("clamps progress when the community exceeds the target", () => {
    expect(goalPercent(0, 3)).toBe(0);
    expect(goalPercent(3, 3)).toBe(100);
    expect(goalPercent(5, 3)).toBe(100);
    expect(goalPercent(1, 0)).toBe(0);
  });
  it("requires both targets and reflects withdrawn support", () => {
    expect(communityGoalReached(goal)).toBe(false);
    expect(communityGoalReached({ ...goal, songwriters: 3, supporters: 2 })).toBe(false);
    expect(communityGoalReached({ ...goal, songwriters: 3, supporters: 3 })).toBe(true);
    expect(communityGoalReached({ ...goal, songwriters: 2, supporters: 3 })).toBe(false);
  });
  it("isolates query caches by account", () => {
    expect(communityGoalKey("one")).not.toEqual(communityGoalKey("two"));
  });
});

describe("featured worldwide community goal", () => {
  it("preserves compatibility with older server responses and normal Spotlight weeks", () => {
    expect(isCommunityGoal(goal)).toBe(true);
    expect(isCommunityGoal({ ...goal, featured: { kind: "spotlight" } })).toBe(true);
  });
  it("accepts active and paused live music progress", () => {
    expect(isCommunityGoal({ ...goal, featured: { kind: "live_music", status: "active", bands: 2, target: 3 } })).toBe(true);
    expect(isCommunityGoal({ ...goal, featured: { kind: "live_music", status: "paused", bands: null, target: 3 } })).toBe(true);
  });
  it("rejects unsupported types, invalid counts and misleading paused progress", () => {
    expect(isCommunityGoal({ ...goal, featured: { kind: "studio" } })).toBe(false);
    expect(isCommunityGoal({ ...goal, featured: { kind: "live_music", status: "active", bands: -1, target: 3 } })).toBe(false);
    expect(isCommunityGoal({ ...goal, featured: { kind: "live_music", status: "active", bands: 1, target: 0 } })).toBe(false);
    expect(isCommunityGoal({ ...goal, featured: { kind: "live_music", status: "paused", bands: 0, target: 3 } })).toBe(false);
    expect(isCommunityGoal({ ...goal, featured: { kind: "live_music", status: "active", bands: null, target: 3 } })).toBe(false);
  });
});
