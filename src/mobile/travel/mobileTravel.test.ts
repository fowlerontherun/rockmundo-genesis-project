import { describe, expect, it } from "vitest";
import { formatCountdown, splitTrips, transportLabel, tripPhase, type CompanionTrip } from "./mobileTravel";

const now = new Date("2026-12-19T12:00:00Z");
const iso = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
const trip = (id: string, status: string, departs: number, arrives: number): CompanionTrip => ({
  id, status, transport_type: "private_jet", scheduled_departure_time: iso(departs), departure_time: iso(departs), arrival_time: iso(arrives),
  from_city: { name: "London", country: "United Kingdom" }, to_city: { name: "Paris", country: "France" },
});

describe("companion travel", () => {
  it("separates booked or ongoing trips from finished ones and hides cancelled trips", () => {
    const { current, past } = splitTrips([trip("later", "scheduled", 30, 34), trip("soon", "scheduled", 2, 5), trip("moving", "in_progress", -1, 1),
      trip("done", "completed", -20, -18), trip("stale", "scheduled", -10, -8), trip("off", "cancelled", 3, 4)], now);
    expect(current.map((t) => t.id)).toEqual(["moving", "soon", "later"]);
    expect(past.map((t) => t.id)).toEqual(["stale", "done"]);
  });

  it("describes departure and arrival countdowns", () => {
    expect(tripPhase(trip("a", "scheduled", 2.5, 6), now)).toEqual({ label: "Departs in 2h 30m", travelling: false });
    expect(tripPhase(trip("b", "in_progress", -1, 0.75), now)).toEqual({ label: "Arrives in 45m", travelling: true });
    expect(tripPhase(trip("c", "completed", -5, -2), now).label).toBe("Arrived");
    expect(tripPhase(trip("d", "scheduled", -5, -2), now).label).toBe("Arrival being confirmed");
  });

  it("formats durations and transport names", () => {
    expect(formatCountdown(30_000)).toBe("under a minute");
    expect(formatCountdown(3 * 3_600_000)).toBe("3h");
    expect(formatCountdown(50 * 3_600_000)).toBe("2d 2h");
    expect(transportLabel("private_jet")).toBe("Private jet");
    expect(transportLabel(null)).toBe("Travel");
  });
});
