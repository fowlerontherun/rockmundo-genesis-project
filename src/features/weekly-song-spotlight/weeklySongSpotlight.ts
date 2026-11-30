import type { SongwritingProject } from "@/hooks/useSongwritingData";

export const WEEKLY_SONG_PROMPTS = [
  "Your hometown anthem",
  "A late-night song",
  "A fresh start",
  "A song for the road",
  "Something that makes you smile",
  "A festival singalong",
  "Your biggest dream",
  "An unexpected friendship",
] as const;

export function spotlightPrompt(weekStart: string): string {
  const timestamp = Date.parse(`${weekStart}T00:00:00Z`);
  if (!Number.isFinite(timestamp)) return WEEKLY_SONG_PROMPTS[0];
  const index = Math.floor(timestamp / 604800000) % WEEKLY_SONG_PROMPTS.length;
  return WEEKLY_SONG_PROMPTS[(index + WEEKLY_SONG_PROMPTS.length) % WEEKLY_SONG_PROMPTS.length];
}

// Catalog conversion is not required: finished projects are the creative milestone.
export function eligibleSpotlightProjects(
  projects: ReadonlyArray<Pick<SongwritingProject, "id" | "title" | "status">>,
) {
  return projects.filter((project) =>
    Boolean(project.id && project.title.trim()) &&
    ["completed", "converted"].includes((project.status ?? "").toLowerCase()),
  );
}
