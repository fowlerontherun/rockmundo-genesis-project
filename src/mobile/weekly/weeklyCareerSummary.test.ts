import { describe, expect, it } from "vitest";
import { requireCompleteRows, requireExactCount, summarizeWeeklyXp, weeklyWindow } from "./weeklyCareerSummary";

describe("weekly career summary", () => {
  it("uses exactly seven elapsed days, with one exclusive end", () => {
    expect(weeklyWindow(new Date("2026-12-01T18:30:00Z"))).toEqual({
      start: "2026-11-24T18:30:00.000Z", end: "2026-12-01T18:30:00.000Z",
    });
  });

  it("counts positive ledger entries once and distinct awarded skills, not levels", () => {
    expect(summarizeWeeklyXp([
      { id: "a", xp_amount: 50, skill_slug: "guitar" },
      { id: "a", xp_amount: 50, skill_slug: "guitar" },
      { id: "b", xp_amount: 25, skill_slug: "guitar" },
      { id: "c", xp_amount: -20, skill_slug: "bass" },
      { id: "d", xp_amount: 10, skill_slug: null },
      { id: "e", xp_amount: 15, skill_slug: "bass" },
      { id: "f", xp_amount: null, skill_slug: "drums" },
    ])).toEqual({ xpEarned: 100, skillsAwardedXp: 2 });
  });

  it("accepts exact empty totals but rejects incomplete or invalid results", () => {
    expect(requireCompleteRows([], 0)).toEqual([]);
    expect(requireExactCount(0)).toBe(0);
    expect(() => requireCompleteRows([{ id: "a" }], 2)).toThrow();
    expect(() => requireCompleteRows([], null)).toThrow();
    expect(() => requireCompleteRows(null, 0)).toThrow();
    expect(() => requireExactCount(null)).toThrow();
    expect(() => requireExactCount(-1)).toThrow();
    expect(() => requireCompleteRows(Array(1001).fill({ id: "a" }), 1001)).toThrow();
  });
});
