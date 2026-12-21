import { describe, expect, it } from "vitest";
import { validRouteCoordinates, calendarDayLabel, itineraryGapDays } from "./tourPresentation";
describe("tour presentation", () => {
  it("accepts real zero coordinates and rejects missing or invalid positions", () => {
    expect(validRouteCoordinates(0,0)).toBe(true);
    expect(validRouteCoordinates(null,1)).toBe(false);
    expect(validRouteCoordinates(91,0)).toBe(false);
    expect(validRouteCoordinates(0,181)).toBe(false);
    expect(validRouteCoordinates(NaN,0)).toBe(false);
  });
  it("keeps date-only tour days independent of the viewer timezone", () => {
    expect(calendarDayLabel("2026-12-21")).toBe("21 Dec 2026");
    expect(calendarDayLabel("2026-02-30")).toBe("Date unavailable");
    expect(calendarDayLabel(null)).toBe("Date unavailable");
  });
  it("counts only intervening calendar days, not invented travel or rest bookings", () => {
    expect(itineraryGapDays("2026-12-21","2026-12-24")).toBe(2);
    expect(itineraryGapDays("2026-12-21","2026-12-22")).toBe(0);
    expect(itineraryGapDays("2026-12-21","2026-12-21")).toBe(0);
    expect(itineraryGapDays("2026-12-22","2026-12-21")).toBeNull();
    expect(itineraryGapDays("2026-12-21T23:00:00Z","2026-12-24")).toBeNull();
  });
});
