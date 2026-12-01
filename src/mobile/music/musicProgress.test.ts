import { describe, expect, it } from "vitest";
import { combineRecordings, isActiveWriting, progressPercent, writingStage, type MobileRecordingSession } from "./musicProgress";

const session = (id: string, status: string, start: string): MobileRecordingSession => ({
  id, status, band_id: null, profile_id: "character-a", scheduled_start: start,
  scheduled_end: start, completed_at: null, songs: { title: `Song ${id}` },
});

describe("mobile music snapshot presentation", () => {
  it("labels writing stages without treating a converted project as unfinished", () => {
    expect(isActiveWriting({ status: "draft" })).toBe(true);
    expect(isActiveWriting({ status: "writing" })).toBe(true);
    expect(isActiveWriting({ status: "arranging" })).toBe(true);
    expect(isActiveWriting({ status: "completed" })).toBe(false);
    expect(isActiveWriting({ status: "converted" })).toBe(false);
    expect(writingStage("completed")).toBe("Writing complete");
    expect(writingStage("converted")).toBe("Song created");
  });

  it("clamps only valid progress values", () => {
    expect(progressPercent(-4)).toBe(0);
    expect(progressPercent(50)).toBe(3);
    expect(progressPercent(500)).toBe(25);
    expect(progressPercent(1000)).toBe(50);
    expect(progressPercent(2000)).toBe(100);
    expect(progressPercent(2500)).toBe(100);
    expect(progressPercent(null)).toBeNull();
    expect(progressPercent(Number.NaN)).toBeNull();
  });

  it("deduplicates character and band sessions and prioritises live and scheduled recordings", () => {
    const personal = [session("done", "completed", "2026-12-01T10:00:00Z"), session("shared", "scheduled", "2026-12-05T10:00:00Z")];
    const band = [session("shared", "scheduled", "2026-12-05T10:00:00Z"), session("live", "in_progress", "2026-12-02T10:00:00Z")];
    expect(combineRecordings(personal, band).map((row) => row.id)).toEqual(["live", "shared", "done"]);
  });
});
