import { describe, expect, it } from "vitest";
import { buildSteps, shouldPreviewFirstRecord } from "./GettingStartedPanel";

const profile = { display_name: "New Artist", age: 21 };
const base = {
  skillRows: 1,
  projectCount: 0,
  songCount: 0,
  recordingCount: 0,
  activityCount: 1,
  bandCount: 0,
  releasedCount: 0,
};

describe("first recording onboarding", () => {
  it("does not send a player with only an unfinished project to the studio", () => {
    const steps = buildSteps(profile, { ...base, projectCount: 1 });
    expect(steps.find(step => step.id === "finish-song")?.completed).toBe(false);
    expect(steps.some(step => step.id === "record-song")).toBe(false);
  });

  it("makes the first recording a required milestone after writing", () => {
    const steps = buildSteps(profile, { ...base, projectCount: 1, songCount: 1 });
    const recording = steps.find(step => step.id === "record-song");
    expect(recording).toMatchObject({ completed: false, href: "/recording-studio" });
    expect(recording?.optional).not.toBe(true);
    expect(steps.filter(step => !step.optional && !step.completed)[0]?.id).toBe("record-song");
    expect(steps.find(step => step.id === "band")?.optional).toBe(true);
  });

  it("unlocks release guidance after the recording is complete", () => {
    const steps = buildSteps(profile, { ...base, projectCount: 1, songCount: 1, recordingCount: 1 });
    expect(steps.find(step => step.id === "record-song")?.completed).toBe(true);
    expect(steps.find(step => step.id === "release")).toMatchObject({
      completed: false, href: "/release-manager",
    });
  });

  it("marks the release milestone complete for a released song", () => {
    const steps = buildSteps(profile, {
      ...base, projectCount: 1, songCount: 1, recordingCount: 1, releasedCount: 1,
    });
    expect(steps.filter(step => !step.optional).every(step => step.completed)).toBe(true);
  });
});

describe("first record invitation", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  it("invites recent accounts with no song or recording without promising eligibility", () => {
    expect(shouldPreviewFirstRecord("2026-11-30T12:00:00Z", base, now)).toBe(true);
    expect(shouldPreviewFirstRecord("2026-11-30T12:00:00Z", { ...base, songCount: 1 }, now)).toBe(false);
    expect(shouldPreviewFirstRecord("2026-11-30T12:00:00Z", { ...base, recordingCount: 1 }, now)).toBe(false);
  });
  it("does not advertise the starter offer to older accounts or unknown/future dates", () => {
    expect(shouldPreviewFirstRecord("2026-11-24T12:00:00Z", base, now)).toBe(false);
    expect(shouldPreviewFirstRecord(null, base, now)).toBe(false);
    expect(shouldPreviewFirstRecord("not-a-date", base, now)).toBe(false);
    expect(shouldPreviewFirstRecord("2026-12-02T12:00:00Z", base, now)).toBe(false);
  });
});
