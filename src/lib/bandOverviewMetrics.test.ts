import { describe, expect, it } from "vitest";
import { bandOverviewMetrics } from "./bandOverviewMetrics";

describe("band overview metrics", () => {
  it("uses actual numeric values, including zero and negative balances", () => {
    const result = bandOverviewMetrics({ fame: 0, weekly_fans: 0, chemistry_level: 0, band_balance: -25, performance_count: 0 }, []);
    expect(result.fame).toBe("0");
    expect(result.chemistry).toBe("0");
    expect(result.members).toBe("0");
    expect(result.performances).toBe("0");
    expect(result.weeklyFans).toBe("Stored weekly fans: 0");
    expect(result.balance).toBe(new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(-25));
  });
  it("does not represent missing or malformed data as zero", () => {
    const result = bandOverviewMetrics({ fame: NaN, chemistry_level: null, band_balance: Infinity, performance_count: "5" }, null);
    expect(result.fame).toBe("Unavailable");
    expect(result.chemistry).toBe("Unavailable");
    expect(result.balance).toBe("Unavailable");
    expect(result.performances).toBe("Unavailable");
    expect(result.members).toBe("Unavailable");
  });
  it("counts only active roster entries and labels capacity separately", () => {
    const result = bandOverviewMetrics({ max_members: 5 }, [{ member_status: "active" }, { member_status: "inactive" }, { member_status: "active" }, { member_status: null }]);
    expect(result.members).toBe("2");
    expect(result.memberDescription).toBe("Active members · capacity 5");
  });
});
