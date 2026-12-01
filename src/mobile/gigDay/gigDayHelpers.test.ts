import { describe, expect, it } from "vitest";
import type { CompanionGig } from "../band/mobileBandSnapshot";
import { countdownToGig, gigCalendarReminder, venueLocalTime } from "./gigDayHelpers";

const gig: CompanionGig = {
  id: "gig-123", band_id: "band-a", scheduled_date: "2026-12-10T19:00:00.000Z",
  status: "confirmed", setlist_id: "setlist-1", tour_id: "tour-1",
  tickets_sold: 20, predicted_tickets: 40,
  venues: { name: "The Hall", capacity: 200, location: "Dock Road", cities: { id: "city-1", name: "London", timezone: "Europe/London" } },
};

describe("gig-day companion helpers", () => {
  it("uses a ticking countdown and respects in-progress and overdue shows", () => {
    expect(countdownToGig(gig, new Date("2026-12-09T18:00:00Z"))).toBe("1d 1h until show");
    expect(countdownToGig(gig, new Date("2026-12-10T18:15:00Z"))).toBe("45m until show");
    expect(countdownToGig(gig, new Date("2026-12-10T19:01:00Z"))).toBe("Scheduled start has passed");
    expect(countdownToGig({ ...gig, status: "in_progress" }, new Date("2026-12-10T19:01:00Z"))).toBe("Show in progress");
  });

  it("labels the correct venue timezone and a device-time fallback", () => {
    expect(venueLocalTime("2026-07-01T19:00:00Z", "Europe/London").label).toMatch(/20:00/);
    expect(venueLocalTime(gig.scheduled_date, null).source).toMatch(/Device time/);
    expect(venueLocalTime(gig.scheduled_date, "not-a-timezone").source).toMatch(/Device time/);
  });

  it("exports start-only calendar reminders without inventing a performance duration", () => {
    const ics = gigCalendarReminder(gig, "A Band, With; Punctuation");
    expect(ics).toContain("DTSTART:20261210T190000Z");
    expect(ics).toContain("DURATION:PT0S");
    expect(ics).toContain("SUMMARY:Gig start: A Band\\, With\\; Punctuation");
    expect(ics).toContain("LOCATION:The Hall\\, London");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("TRIGGER:-PT1H");
    expect(ics).not.toContain("DTEND:");
  });
});
