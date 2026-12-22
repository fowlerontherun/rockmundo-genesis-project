// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getBattleNewsDateRanges } from "./battleNewsDates";

describe("getBattleNewsDateRanges", () => {
  it.each([new Date(2026, 6, 28, 12), new Date(2026, 7, 1), new Date(2026, 2, 29, 15), new Date(2026, 9, 25, 15)])(
    "uses consecutive local midnights around %s", date => {
      const rows = getBattleNewsDateRanges(date);
      const boundaries = [rows.yesterdayStart, rows.todayStart, rows.tomorrowStart];
      for (const [index, timestamp] of boundaries.entries()) {
        const expected = new Date(date);
        expected.setHours(0, 0, 0, 0);
        expected.setDate(expected.getDate() + index - 1);
        expect(timestamp).toBe(expected.toISOString());
      }
    },
  );
});
