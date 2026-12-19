import { describe, expect, it } from "vitest";
import { MUSIC_GENRES } from "@/data/genres";
import { buildQuickSongDraft } from "./quickSong";

describe("phone quick song draft", () => {
  it("requires a title and a real genre", () => {
    expect(buildQuickSongDraft("   ", MUSIC_GENRES[0])).toEqual({ draft: null, error: "Give your song a working title." });
    expect(buildQuickSongDraft("Neon Tide", "")).toEqual({ draft: null, error: "Choose a genre to continue." });
    expect(buildQuickSongDraft("Neon Tide", "Not A Genre").draft).toBeNull();
    expect(buildQuickSongDraft("x".repeat(121), MUSIC_GENRES[0]).draft).toBeNull();
  });

  it("saves the same basic solo draft as the full game's quick create", () => {
    const result = buildQuickSongDraft("  Neon Tide ", MUSIC_GENRES[0]);
    expect(result.error).toBeNull();
    if (!result.draft) throw new Error("draft missing");
    expect(result.draft.title).toBe("Neon Tide");
    expect(result.draft.genres).toEqual([MUSIC_GENRES[0]]);
    expect(result.draft.creative_brief).toMatchObject({ genre: MUSIC_GENRES[0], creation_mode: "basic", writing_mode: "solo", co_writers: [] });
  });
});

it("preserves entered lyrics in the saved phone draft", () => {
  const result = buildQuickSongDraft("Neon Tide", MUSIC_GENRES[0], {}, "  [Verse]\nWalking home\n\n[Chorus]\nNeon tide  ");
  expect(result.draft?.initial_lyrics).toBe("[Verse]\nWalking home\n\n[Chorus]\nNeon tide");
});
