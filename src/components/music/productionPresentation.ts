type Session = { status?: string | null };
export type ProductionMetric = { label: string; value: number | null };
export function summarizeRecordingSessions(sessions: readonly Session[] | null): ProductionMetric[] {
  return ([["In progress", "in_progress"], ["Scheduled", "scheduled"], ["Completed", "completed"]] as const).map(([label, status]) => ({
    label, value: sessions === null ? null : sessions.filter(session => session.status === status).length,
  }));
}
/** Booking time is not evidence that manufacturing completed. */
export function manufacturingWindow(start: string | null, end: string | null, now: number) {
  const from = start ? Date.parse(start) : NaN;
  const to = end ? Date.parse(end) : NaN;
  if (!Number.isFinite(from) || !Number.isFinite(to) || !Number.isFinite(now) || to <= from)
    return { percent: null, label: "Schedule unavailable" };
  const percent = Math.max(0, Math.min(100, Math.floor((now - from) / (to - from) * 100)));
  return { percent, label: now >= to ? "Awaiting manufacturing status update" : `${Math.ceil((to - now) / 3600000)}h until scheduled completion` };
}

type TrackSummary = { song?: { title?: string | null; quality_score?: number | null } | null };
/** A missing track or rating must not lower a real release's displayed quality to zero. */
export function releaseTrackQuality(tracks?: readonly TrackSummary[] | null): number | null {
  if (!tracks?.length) return null;
  const scores = tracks.map(track => track.song?.quality_score);
  if (!scores.every((score): score is number => typeof score === "number" && Number.isFinite(score))) return null;
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}
export function matchesReleaseSearch(release: {
  title?: string | null; artist_name?: string | null; release_songs?: readonly TrackSummary[] | null;
}, search: string): boolean {
  const query = search.trim().toLocaleLowerCase();
  if (!query) return true;
  return [release.title, release.artist_name, ...(release.release_songs ?? []).map(track => track.song?.title)]
    .some(value => typeof value === "string" && value.toLocaleLowerCase().includes(query));
}
