import type { SongwritingProject } from "@/hooks/useSongwritingData";

export type SongwritingProjectStage = "writing" | "ready" | "finished";

// Completing the writing stage is not the same as creating a catalogue song.
// Historical projects may have a completed status before both progress fields
// reached 2000; retain their finish action so they can be reconciled safely by
// the authoritative server RPC.
export function getSongwritingProjectStage(
  project: Pick<SongwritingProject, "status" | "song_id" | "music_progress" | "lyrics_progress">,
): SongwritingProjectStage {
  const status = (project.status ?? "").toLowerCase();
  if (project.song_id || status === "converted") return "finished";
  if (
    ["completed", "complete", "ready_to_finish"].includes(status) ||
    (project.music_progress ?? 0) >= 2000 && (project.lyrics_progress ?? 0) >= 2000
  ) return "ready";
  return "writing";
}

export function writingDeskProjects(projects: readonly SongwritingProject[]): SongwritingProject[] {
  // Keep the next actionable step on top without changing the order of drafts.
  return projects
    .filter((project) => getSongwritingProjectStage(project) !== "finished")
    .sort((a, b) => Number(getSongwritingProjectStage(b) === "ready") - Number(getSongwritingProjectStage(a) === "ready"));
}
