import type { ShareMoment } from "./types";

export interface CompletedSongMilestone {
  id: string;
  title: string;
  genre?: string | null;
  isFirstSong?: boolean;
}

// The songwriting song list can include drafts from other creation paths.
// Only a project with a server-persisted song link proves the writing milestone.
export function isWrittenSong(songId: string, projects: ReadonlyArray<{ song_id?: string | null }>): boolean {
  return projects.some((project) => project.song_id === songId);
}

// A successful RPC can also return an idempotent duplicate response. Only a
// newly created, server-confirmed song should trigger the celebration prompt.
export function createdSongId(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const response = result as { song_id?: unknown; duplicate?: unknown; created?: unknown };
  if (response.duplicate === true || response.created === false) return null;
  if (typeof response.song_id !== "string" || !response.song_id.trim()) return null;
  return response.song_id;
}

export function songwritingMilestoneMoment(
  song: CompletedSongMilestone,
  publicDestination: string,
  createdAt = new Date().toISOString(),
): ShareMoment {
  return {
    version: 1,
    type: "achievement",
    id: song.id,
    eyebrow: song.isFirstSong ? "FIRST SONG WRITTEN" : "SONGWRITING MILESTONE",
    headline: song.title,
    subheadline: song.isFirstSong
      ? "I finished my first song in RockMundo!"
      : "I finished writing a song in RockMundo!",
    metrics: [
      { label: "Milestone", value: song.isFirstSong ? "First song" : "Song completed" },
      ...(song.genre ? [{ label: "Genre", value: song.genre }] : []),
    ],
    // A private catalog song must never be represented as a publicly playable
    // track. The poster links to RockMundo's public landing page instead.
    destinationUrl: publicDestination,
    callToAction: "Start your music career",
    createdAt,
  };
}
