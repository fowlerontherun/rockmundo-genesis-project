import { describe, expect, it } from "vitest";
import type { SongwritingProject } from "@/hooks/useSongwritingData";
import { getSongwritingProjectStage, writingDeskProjects } from "./songwritingProjectStage";

const project = (id: string, status: string, music = 0, lyrics = 0, song_id: string | null = null) =>
  ({ id, status, music_progress: music, lyrics_progress: lyrics, song_id }) as SongwritingProject;

describe("songwriting writing-desk stages", () => {
  it("keeps writing-completed but unconverted projects ready to finish", () => {
    expect(getSongwritingProjectStage(project("legacy", "completed", 1500, 2000))).toBe("ready");
    expect(getSongwritingProjectStage(project("other", "complete", 2000, 2000))).toBe("ready");
    expect(getSongwritingProjectStage(project("new", "writing", 2000, 2000))).toBe("ready");
    expect(getSongwritingProjectStage(project("draft", "draft", 1900, 2000))).toBe("writing");
  });

  it("treats catalogue links and converted status as finished", () => {
    expect(getSongwritingProjectStage(project("done", "completed", 2000, 2000, "song-1"))).toBe("finished");
    expect(getSongwritingProjectStage(project("old", "converted"))).toBe("finished");
  });

  it("shows ready-to-finish projects first, leaving finished songs in the catalogue", () => {
    expect(writingDeskProjects([
      project("draft", "draft"),
      project("finished", "converted", 2000, 2000, "song-1"),
      project("ready", "completed"),
    ]).map((item) => item.id)).toEqual(["ready", "draft"]);
  });
});
