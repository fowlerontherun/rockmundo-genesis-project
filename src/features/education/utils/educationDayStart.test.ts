import { describe, expect, it } from "vitest";
import { educationLocalDay, educationDayStart, previousEducationDay } from "./educationLocalDay";
describe("education calendar boundaries", () => {
  it("uses the character timezone rather than browser timezone", () => {
    expect(educationLocalDay(new Date("2026-12-14T23:30:00Z"), "Asia/Tokyo")).toBe("2026-12-15");
    expect(educationDayStart("2026-12-15", "Asia/Tokyo").toISOString()).toBe("2026-12-14T15:00:00.000Z");
  });
  it("handles a 23-hour spring DST day", () => {
    expect(educationDayStart("2026-03-30", "Europe/London").getTime() - educationDayStart("2026-03-29", "Europe/London").getTime()).toBe(23 * 3600000);
  });
  it("handles a 25-hour autumn DST day", () => {
    expect(educationDayStart("2026-10-26", "Europe/London").getTime() - educationDayStart("2026-10-25", "Europe/London").getTime()).toBe(25 * 3600000);
  });
  it("handles a previous day across a year boundary", () => expect(previousEducationDay("2026-01-01")).toBe("2025-12-31"));
});
