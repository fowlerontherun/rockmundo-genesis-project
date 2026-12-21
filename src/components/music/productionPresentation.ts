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
