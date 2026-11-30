import { describe, expect, it } from "vitest";
import { buildSteps } from "./GettingStartedPanel";

describe("GettingStartedPanel step generation", () => {
  it("shows first-step prompts with valid routes for a new player", () => {
    const steps = buildSteps({ id: "profile-1", level: 1 }, { skillRows: 0, projectCount: 0, songCount: 0, recordingCount: 0, activityCount: 0, bandCount: 0 });

    expect(steps.map((step) => step.id)).toEqual(["profile", "skills", "song", "activity"]);
    expect(steps.every((step) => step.href.startsWith("/"))).toBe(true);
    expect(steps.find((step) => step.id === "song")?.href).toBe("/songwriting");
    expect(steps.find((step) => step.id === "skills")?.href).toBe("/skills");
    expect(steps.some((step) => step.id === "finish-song")).toBe(false);
  });

  it("does not generate inappropriate beginner blockers for established players with progress", () => {
    const steps = buildSteps(
      { id: "profile-1", level: 8, display_name: "Beta Vet", city_id: "city-1" },
      { skillRows: 6, projectCount: 3, songCount: 3, recordingCount: 1, activityCount: 2, bandCount: 1 },
    );

    expect(steps.filter((step) => ["profile", "skills", "song", "activity"].includes(step.id)).every((step) => step.completed)).toBe(true);
    expect(steps.find((step) => step.id === "finish-song")?.completed).toBe(true);
    expect(steps.filter((step) => !step.completed).map((step) => step.id)).toEqual(["release"]);
    expect(steps.some((step) => step.id === "release" && step.href === "/release-manager")).toBe(true);
  });

  it("credits an in-progress songwriting project as an early creative milestone", () => {
    const steps = buildSteps(
      { id: "profile-1", display_name: "New Artist", current_city_id: "city-1" },
      { skillRows: 1, projectCount: 1, songCount: 0, recordingCount: 0, activityCount: 1, bandCount: 0 },
    );

    expect(steps.find((step) => step.id === "profile")?.completed).toBe(true);
    expect(steps.find((step) => step.id === "song")?.completed).toBe(true);
    expect(steps.find((step) => step.id === "finish-song")).toMatchObject({
      completed: false,
      href: "/songwriting",
      cta: "Continue writing",
    });
    expect(steps.find((step) => step.id === "band")?.optional).toBe(true);
  });

  it("unlocks song completion after starting a project and credits the finished song", () => {
    const profile = { id: "profile-1", display_name: "Artist", current_city_id: "city-1" };
    const inProgress = buildSteps(profile, { skillRows: 1, projectCount: 1, songCount: 0, recordingCount: 0, activityCount: 1, bandCount: 0 });
    const finished = buildSteps(profile, { skillRows: 1, projectCount: 1, songCount: 1, recordingCount: 0, activityCount: 1, bandCount: 0 });

    expect(inProgress.find((step) => step.id === "finish-song")?.completed).toBe(false);
    expect(finished.find((step) => step.id === "finish-song")?.completed).toBe(true);
    expect(finished.find((step) => step.id === "finish-song")?.cta).toBe("View your song");
  });
});
