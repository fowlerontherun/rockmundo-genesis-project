import { describe, expect, it } from "vitest";
import { artistWaitingCounts, festivalCountdown, festivalSaleLabel, filterDirectoryFestivals, ownerNextStep } from "./festivalGuidance";

describe("festival countdown", () => {
  it("counts whole days and names tomorrow", () => {
    expect(festivalCountdown("2030-06-10", "2030-06-12", "2030-06-01")).toMatchObject({ timing: "upcoming", label: "Starts in 9 days", daysToGo: 9 });
    expect(festivalCountdown("2030-06-10", "2030-06-12", "2030-06-09").label).toBe("Starts tomorrow");
  });
  it("shows the running day while the festival is on, then finished", () => {
    expect(festivalCountdown("2030-06-10", "2030-06-12", "2030-06-11")).toMatchObject({ timing: "live", label: "On now · day 2 of 3" });
    expect(festivalCountdown("2030-06-10", "2030-06-10", "2030-06-10").label).toBe("On today");
    expect(festivalCountdown("2030-06-10", "2030-06-12", "2030-06-13").timing).toBe("finished");
  });
  it("never invents a date", () => {
    expect(festivalCountdown(null, null, "2030-06-01")).toMatchObject({ timing: "unscheduled", daysToGo: null });
    expect(festivalCountdown("soon", null, "2030-06-01").timing).toBe("unscheduled");
  });
});

describe("owner next step", () => {
  const ready = { status: "planning", planningStatus: "ready", readinessScore: 100, planReady: true };
  it("only points at the plan while other sections are locked", () => {
    expect(ownerNextStep({ ...ready, status: "on_sale", planReady: false, planningStatus: "in_progress", readinessScore: 60 }, false))
      .toMatchObject({ section: "plan", actionLabel: "Continue the plan" });
    expect(ownerNextStep({ ...ready, planReady: false, planningStatus: "not_started", readinessScore: 0 }, false).actionLabel).toBe("Start the plan");
  });
  it("follows the festival through line-up, tickets and the live event", () => {
    expect(ownerNextStep(ready, false).section).toBe("lineup");
    expect(ownerNextStep({ ...ready, status: "announced" }, false).section).toBe("tickets");
    expect(ownerNextStep({ ...ready, status: "on_sale" }, false).section).toBe("tickets");
    expect(ownerNextStep({ ...ready, status: "live" }, false).section).toBe("live");
  });
  it("offers planning the next year only when it is allowed", () => {
    expect(ownerNextStep(null, true).actionLabel).toBe("Plan next annual Festival");
    expect(ownerNextStep(null, false).actionLabel).toBe("View previous results");
  });
});

describe("festival directory filters", () => {
  const list = [
    { id: "b", name: "Beta Fest", city: "Leeds", country: "United Kingdom", startsAt: "2030-08-01T10:00:00Z", launchStatus: "tickets_on_sale", soldOut: false, lineup: [{ artistName: "Shockmasters" }] },
    { id: "a", name: "Alpha Fest", city: "Paris", country: "France", startsAt: "2030-07-01T10:00:00Z", launchStatus: "launched", soldOut: false, lineup: null },
    { id: "c", name: "Gamma Fest", city: "Leeds", country: "United Kingdom", startsAt: "2030-09-01T10:00:00Z", launchStatus: "tickets_on_sale", soldOut: true, lineup: [] },
  ];
  const base = { query: "", filter: "all" as const, myFestivalIds: new Set<string>(), now: Date.parse("2030-01-01T00:00:00Z") };
  it("puts finished festivals after upcoming ones and never lists them as on sale", () => {
    const now = Date.parse("2030-07-15T00:00:00Z");
    expect(filterDirectoryFestivals(list, { ...base, now }).map((f) => f.id)).toEqual(["b", "c", "a"]);
    expect(filterDirectoryFestivals([{ ...list[0], endsAt: "2030-08-02T10:00:00Z" }], { ...base, filter: "on_sale", now: Date.parse("2030-08-03T00:00:00Z") })).toEqual([]);
  });
  it("lists the soonest festival first", () => {
    expect(filterDirectoryFestivals(list, base).map((f) => f.id)).toEqual(["a", "b", "c"]);
  });
  it("searches names, places and announced acts", () => {
    expect(filterDirectoryFestivals(list, { ...base, query: "leeds" }).map((f) => f.id)).toEqual(["b", "c"]);
    expect(filterDirectoryFestivals(list, { ...base, query: " shockm " }).map((f) => f.id)).toEqual(["b"]);
  });
  it("on sale excludes sold-out and unopened festivals; mine keeps only ticketed ones", () => {
    expect(filterDirectoryFestivals(list, { ...base, filter: "on_sale" }).map((f) => f.id)).toEqual(["b"]);
    expect(filterDirectoryFestivals(list, { ...base, filter: "mine", myFestivalIds: new Set(["c"]) }).map((f) => f.id)).toEqual(["c"]);
  });
  it("removes stale on-sale listings when the admission allocation runs out", () => {
    const exhausted = { ...list[1], ticketSales: { admissionTicketAllocation: 25, admissionTicketsAvailable: 0 } };
    expect(filterDirectoryFestivals([exhausted], { ...base, filter: "on_sale" })).toEqual([]);
    expect(filterDirectoryFestivals([exhausted], base)).toEqual([exhausted]);
  });
  it("uses plain sale labels", () => {
    expect(festivalSaleLabel("tickets_on_sale", true)).toBe("Sold out");
    expect(festivalSaleLabel("launched", false)).toBe("Announced");
    expect(festivalSaleLabel("launch_review", false)).toBe("Coming soon");
  });
});

describe("band inbox", () => {
  it("counts only what is waiting on the act", () => {
    expect(artistWaitingCounts({
      invitations: ["sent", "viewed", "interested", "declined"],
      offers: ["sent", "countered", "accepted"],
      applications: ["submitted", "offer_pending"],
    })).toEqual({ invitations: 2, offers: 2, applications: 1 });
  });
});
