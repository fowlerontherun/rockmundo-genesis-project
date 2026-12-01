import { describe, expect, it } from "vitest";
import { chooseResumeAction, resumeDismissKey, type ResumeSnapshot } from "./resumeAction";

const now = Date.parse("2026-12-01T12:00:00Z");
const empty: ResumeSnapshot = { upcoming: null, project: null, draftSong: null };
const project = { title: "New song", status: "writing" };
const draftSong = { title: "Written song" };
const upcoming = { title: "Rehearsal", scheduled_start: "2026-12-01T15:00:00Z" };

describe("career resume", () => {
  it("prioritises imminent commitments", () => {
    expect(chooseResumeAction({ upcoming, project, draftSong }, now).href).toBe("/schedule");
  });
  it("resumes writing before a distant commitment or draft recording", () => {
    expect(chooseResumeAction({ upcoming: { ...upcoming, scheduled_start: "2026-12-04T12:00:00Z" }, project, draftSong }, now).href).toBe("/songwriting");
  });
  it("distinguishes a completed project from unfinished writing", () => {
    expect(chooseResumeAction({ ...empty, project: { ...project, status: "completed" } }, now).title).toBe("Review your finished project");
  });
  it("offers the studio for an existing draft song", () => {
    expect(chooseResumeAction({ ...empty, draftSong }, now).href).toBe("/recording-studio");
  });
  it("does not recommend an expired activity", () => {
    expect(chooseResumeAction({ ...empty, upcoming: { ...upcoming, scheduled_start: "2026-11-30T12:00:00Z" } }, now).href).toBe("/music");
  });
  it("falls back to music hub if no work is pending", () => {
    expect(chooseResumeAction(empty, now).href).toBe("/music");
  });
  it("offers a distant scheduled activity when no song needs work", () => {
    expect(chooseResumeAction({ ...empty, upcoming: { ...upcoming, scheduled_start: "2026-12-04T12:00:00Z" } }, now).href).toBe("/schedule");
  });
  it("scopes dismissals to account and UTC day", () => {
    expect(resumeDismissKey("a", "2026-12-01")).not.toBe(resumeDismissKey("b", "2026-12-01"));
    expect(resumeDismissKey("a", "2026-12-01")).not.toBe(resumeDismissKey("a", "2026-12-02"));
  });
});
