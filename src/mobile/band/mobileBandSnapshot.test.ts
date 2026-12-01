import { describe, expect, it } from "vitest";
import { eligibleCompanionBands, ticketForecastProgress, upcomingCompanionGigs, type CompanionBand, type CompanionGig } from "./mobileBandSnapshot";

const band = (id: string, status = "active"): CompanionBand => ({ id, name: `Band ${id}`, status, fame: 9, total_fans: 70, performance_count: 2 });
const gig = (id: string, scheduled_date: string, status = "scheduled"): CompanionGig => ({
  id, band_id: "a", scheduled_date, status, tickets_sold: 75, predicted_tickets: 150, venues: null,
});

describe("read-only band companion projections", () => {
  it("exposes only active, non-disbanded memberships and deduplicates bands", () => {
    expect(eligibleCompanionBands([
      { band_id: "a", member_status: "active", bands: band("a") },
      { band_id: "a", member_status: "active", bands: band("a") },
      { band_id: "b", member_status: "removed", bands: band("b") },
      { band_id: "c", member_status: "active", bands: band("c", "disbanded") },
      { band_id: "d", member_status: "active", bands: null },
      { band_id: "e", member_status: "active", bands: band("e", "on_hiatus") },
    ]).map((item) => item.id)).toEqual(["a", "e"]);
  });

  it("keeps actual sales distinct from forecast and caps the visual progress only", () => {
    expect(ticketForecastProgress({ tickets_sold: 75, predicted_tickets: 150 })).toEqual({ sold: 75, forecast: 150, percent: 50, forecastReached: false });
    expect(ticketForecastProgress({ tickets_sold: 250, predicted_tickets: 150 })).toEqual({ sold: 250, forecast: 150, percent: 100, forecastReached: true });
    expect(ticketForecastProgress({ tickets_sold: null, predicted_tickets: 150 })).toEqual({ sold: null, forecast: 150, percent: null, forecastReached: false });
    expect(ticketForecastProgress({ tickets_sold: 0, predicted_tickets: 0 })).toEqual({ sold: 0, forecast: null, percent: null, forecastReached: false });
    expect(ticketForecastProgress({ tickets_sold: -1, predicted_tickets: 150 }).sold).toBeNull();
  });

  it("orders upcoming bookings and excludes past, completed and cancelled gigs", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const results = upcomingCompanionGigs([
      gig("later", "2026-12-03T12:00:00Z"),
      gig("past", "2026-11-29T12:00:00Z"),
      gig("cancelled", "2026-12-02T12:00:00Z", "cancelled"),
      gig("earlier", "2026-12-02T12:00:00Z", "confirmed"),
      gig("current", "2026-12-01T11:00:00Z", "in_progress"),
      gig("completed", "2026-12-02T12:00:00Z", "completed"),
      gig("invalid", "not-a-date"),
    ], now);
    expect(results.map((item) => item.id)).toEqual(["current", "earlier", "later"]);
  });
});
