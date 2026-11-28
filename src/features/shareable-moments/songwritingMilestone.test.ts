import { describe, expect, it } from "vitest";
import { createdSongId, isWrittenSong, songwritingMilestoneMoment } from "./songwritingMilestone";

describe("songwriting milestone sharing", () => {
  it("celebrates only new, server-confirmed conversions", () => {
    expect(createdSongId({ song_id: "song-1", created: true, duplicate: false })).toBe("song-1");
    expect(createdSongId({ song_id: "song-1", duplicate: true })).toBeNull();
    expect(createdSongId({ song_id: "song-1", created: false })).toBeNull();
    expect(createdSongId({ error: "song not ready" })).toBeNull();
    expect(createdSongId(null)).toBeNull();
  });

  it("offers a first-song milestone without sharing private audio or links", () => {
    const moment = songwritingMilestoneMoment(
      { id: "song-1", title: "My First Song", genre: "Rock", isFirstSong: true },
      "https://rockmundo.example/?ref=invite",
      "2026-11-28T12:00:00Z",
    );
    expect(moment).toMatchObject({
      type: "achievement",
      eyebrow: "FIRST SONG WRITTEN",
      headline: "My First Song",
      destinationUrl: "https://rockmundo.example/?ref=invite",
    });
    expect(moment).not.toHaveProperty("artworkUrl");
    expect(JSON.stringify(moment)).not.toContain("/song/song-1");
  });

  it("labels later song completions without claiming another first", () => {
    expect(songwritingMilestoneMoment(
      { id: "song-2", title: "Follow-up" }, "https://rockmundo.example/",
    ).eyebrow).toBe("SONGWRITING MILESTONE");
  });

  it("does not offer a writing achievement for unrelated draft catalog songs", () => {
    expect(isWrittenSong("song-1", [{ song_id: "song-1" }, { song_id: null }])).toBe(true);
    expect(isWrittenSong("draft-from-another-flow", [{ song_id: "song-1" }, { song_id: null }])).toBe(false);
  });
});
