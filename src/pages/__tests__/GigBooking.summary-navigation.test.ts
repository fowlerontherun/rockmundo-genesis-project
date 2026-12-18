import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/pages/GigBooking.tsx", "utf8");

describe("Gig management summary navigation", () => {
  it("keeps one selectable summary panel per existing management view", () => {
    const values = [...source.matchAll(/<SummaryTab tab="([^"]+)"/g)].map(match => match[1]);
    expect(values).toEqual(["book", "upcoming", "history", "play-together"]);
    for (const value of values) expect(source).toContain(`<TabsContent value="${value}"`);
    expect(source).not.toContain("<TabsTrigger");
    expect(source).toContain("onValueChange={changeBookingTab}");
  });
  it("does not advertise an unverified booking count", () => {
    expect(source).toContain('!band ? "No band" : upcomingGigsError || festivalAppearancesUnavailable ? "Unavailable" : festivalAppearancesLoading ? "Loading…" : upcomingGigs.length + upcomingFestivals.length');
  });
  it("retains preparation, festival and live performance entry points", () => {
    for (const path of ["/setlists", "/rehearsals", "/band-crew", "/travel", "/festivals", "/gigs/live"]) {
      expect(source).toContain(`to="${path}"`);
    }
  });
});
