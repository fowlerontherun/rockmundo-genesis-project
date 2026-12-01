import { describe, expect, it } from "vitest";
import { getStarterJourney } from "./MobileStarterJourney";
import type { MobileRecordingSession } from "./musicProgress";

const profileId = "character-a";
const pass = { eligible: true, writingComplete: true, songId: "song-a", rehearsalPercent: 100, passUsed: true, bookingId: "session-a" };
const recording = (status: string, owner = profileId, id = "session-a"): MobileRecordingSession => ({
  id, profile_id: owner, band_id: null, status,
  scheduled_start: "2026-12-01T09:00:00Z", scheduled_end: "2026-12-01T13:00:00Z",
  completed_at: status === "completed" ? "2026-12-01T13:00:00Z" : null, songs: { title: "First song" },
});

describe("mobile starter journey", () => {
  it("distinguishes writing completion from saving a song", () => {
    const result = getStarterJourney({ eligible: true, writingComplete: true }, profileId, []);
    expect(result.steps[0].status).toBe("Ready to save");
    expect(result.next).toContain("Finish saving");
  });
  it("only shows free booking guidance when the server makes the pass available", () => {
    const result = getStarterJourney({ eligible: true, writingComplete: true, songId: "song-a", drinkAvailable: true }, profileId, []);
    expect(result.next).toContain("Backstage Energy Drink");
    expect(result.steps[2].status).toBe("Not available");
    expect(getStarterJourney({ eligible: true, writingComplete: true, songId: "song-a", rehearsalPercent: 100, passAvailable: true }, profileId, []).next).toContain("free four-hour recording");
  });
  it("never treats a spent pass alone or an unrelated recording as completion", () => {
    expect(getStarterJourney(pass, profileId, []).steps[3].status).toBe("Check studio");
    expect(getStarterJourney(pass, profileId, [recording("completed", "character-b"), recording("completed", profileId, "other")]).steps[3].status).toBe("Check studio");
    expect(getStarterJourney(pass, profileId, [recording("scheduled")]).steps[3].status).toBe("Scheduled");
  });
  it("distinguishes the completed and failed matching booking", () => {
    expect(getStarterJourney(pass, profileId, [recording("completed")]).next).toContain("Prepare your release");
    expect(getStarterJourney(pass, profileId, [recording("failed")]).steps[3].status).toBe("Failed");
    expect(getStarterJourney(pass, profileId, [recording("cancelled")]).next).toContain("does not return the pass");
  });
});
