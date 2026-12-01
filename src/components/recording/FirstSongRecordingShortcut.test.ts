import { describe, it, expect } from "vitest";
import { isStarterStudio } from "./FirstSongRecordingShortcut";

describe("starter recording studio eligibility", () => {
  const studio = { city_id: "home", company_id: null, is_company_owned: false, minimum_booking_hours: 4 };
  it("accepts a local public four-hour studio", () => {
    expect(isStarterStudio(studio, "home")).toBe(true);
    expect(isStarterStudio({ ...studio, minimum_booking_hours: null }, "home")).toBe(true);
  });
  it("rejects non-local studios", () => {
    expect(isStarterStudio(studio, "away")).toBe(false);
  });
  it("rejects player-owned studios even if one ownership field is missing", () => {
    expect(isStarterStudio({ ...studio, company_id: "company" }, "home")).toBe(false);
    expect(isStarterStudio({ ...studio, is_company_owned: true }, "home")).toBe(false);
  });
  it("rejects studios requiring longer bookings", () => {
    expect(isStarterStudio({ ...studio, minimum_booking_hours: 8 }, "home")).toBe(false);
  });
});
