import { MUSIC_GENRES } from "@/data/genres";
import { canWriteGenre } from "@/utils/songQuality";

export const QUICK_SONG_TITLE_MAX = 120;

export interface QuickSongDraft { title: string; theme_id: null; chord_progression_id: null; initial_lyrics: string | undefined; creative_brief: Record<string, unknown>; genres: string[]; instruments: string[] }

/** Same draft the desktop "quick create" saves: a basic solo project with one genre. */
export function buildQuickSongDraft(title: string, genre: string, skills: Record<string, number> = {}, lyrics = ""):
  { draft: QuickSongDraft | null; error: string | null } {
  const trimmed = title.trim();
  if (!trimmed) return { draft: null, error: "Give your song a working title." };
  if (trimmed.length > QUICK_SONG_TITLE_MAX) return { draft: null, error: `Keep the title under ${QUICK_SONG_TITLE_MAX} characters.` };
  if (!genre || !(MUSIC_GENRES as readonly string[]).includes(genre)) return { draft: null, error: "Choose a genre to continue." };
  if (!canWriteGenre(genre, skills)) return { draft: null, error: "Learn the required genre skill before writing this song." };
  return { error: null, draft: {
    title: trimmed, theme_id: null, chord_progression_id: null, initial_lyrics: lyrics.trim() || undefined,
    creative_brief: { genre, creation_mode: "basic", writing_mode: "solo", familiarity_tags: [genre], co_writers: [], producers: [], session_musicians: [], inspiration_modifiers: [], mood_modifiers: [], rating_revealed_at: null, core_attributes: null },
    genres: [genre], instruments: [],
  } };
}
