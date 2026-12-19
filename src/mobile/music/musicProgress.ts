import { SONGWRITING_PROGRESS_TARGET } from "@/lib/songwritingProgress";

export interface MobileWritingProject {
  lyrics?: string | null;
  initial_lyrics?: string | null;
  id: string;
  title: string;
  status: string | null;
  updated_at: string;
  music_progress: number | null;
  lyrics_progress: number | null;
  sessions_completed: number | null;
  estimated_sessions: number | null;
  is_locked: boolean | null;
  song_id: string | null;
}

export interface MobileRecordingSession {
  id: string;
  status: string;
  band_id: string | null;
  profile_id: string | null;
  scheduled_start: string;
  scheduled_end: string;
  completed_at: string | null;
  songs: { title: string } | null;
}

export interface MobileBandRelease {
  id: string;
  title: string;
  artist_name: string;
  release_type: string;
  release_status: string;
  scheduled_release_date: string | null;
  manufacturing_complete_at: string | null;
  created_at: string;
}

const activeWritingStates = new Set(["draft", "writing", "arranging"]);

export const isActiveWriting = (project: Pick<MobileWritingProject, "status">) =>
  activeWritingStates.has((project.status ?? "").toLowerCase());

export function progressPercent(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value / SONGWRITING_PROGRESS_TARGET * 100))) : null;
}

export function writingStage(status: string | null): string {
  switch (status) {
    case "draft": return "Draft";
    case "writing": return "Writing";
    case "arranging": return "Arranging";
    case "completed": return "Writing complete";
    case "converted": return "Song created";
    default: return status?.replaceAll("_", " ") || "Status unavailable";
  }
}

const recordingPriority = (status: string) => status === "in_progress" ? 0 : status === "scheduled" ? 1 : 2;

/** Duplicate band/personal visibility does not create duplicate recordings. */
export function combineRecordings(personal: MobileRecordingSession[], band: MobileRecordingSession[]): MobileRecordingSession[] {
  return [...new Map([...personal, ...band].map((session) => [session.id, session])).values()]
    .sort((a, b) => recordingPriority(a.status) - recordingPriority(b.status) ||
      Date.parse(b.scheduled_start) - Date.parse(a.scheduled_start));
}
