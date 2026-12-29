import { describe, expect, it } from "vitest";
import { DEFAULT_BALANCE_CONFIG as config, levelForXp, xpForLevel } from "../config";
import { runBalanceGate, runProgressionScenarios } from "../simulations";

describe("balance progression preview", () => {
  it("advances exactly at each published threshold and caps excess XP", () => {
    expect(levelForXp(config, -1)).toBe(1);
    expect(levelForXp(config, 0)).toBe(1);
    expect(levelForXp(config, 537)).toBe(3);
    for (let level = 2; level <= config.progression.xpCurve.maxLevel; level++) {
      const xp = xpForLevel(config, level);
      expect(levelForXp(config, xp - 1)).toBe(level - 1);
      expect(levelForXp(config, xp)).toBe(level);
      expect(levelForXp(config, xp + 1)).toBe(level);
    }
    expect(levelForXp(config, Number.MAX_SAFE_INTEGER)).toBe(config.progression.xpCurve.maxLevel);
  });

  it("applies a proposed daily cap to practice but keeps teaching income separate", () => {
    const practice = { ...config.practice, dailySessionCap: 1 };
    const rows = runProgressionScenarios({ ...config, practice });
    expect(rows.find(row => row.key === "new_active")?.xp).toBe(30 * practice.baseRewardXp);
    const lesson = Math.floor(config.teaching.baseRewardXp * config.teaching.teacherMultiplier);
    expect(rows.find(row => row.key === "teacher")?.xp).toBe(180 * (practice.baseRewardXp + 2 * lesson));
  });

  it("rejects fractional and unbounded level counts before simulation", () => {
    for (const maxLevel of [2.5, Infinity]) {
      const progression = { ...config.progression, xpCurve: { ...config.progression.xpCurve, maxLevel } };
      expect(runBalanceGate({ ...config, progression })).toMatchObject({ ok: false, scenarios: [] });
    }
  });
});
