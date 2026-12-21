type ProgressView = {is_unlocked: boolean; is_max_level: boolean; current_level: number; xp_into_level: number; xp_required_for_next_level: number | null; progress_percent: number};
/** Presentation only; never change XP, eligibility or unlock calculations. */
export function learningProgressLabel(progress: ProgressView, maxLevel?: number): string {
  if (!progress.is_unlocked) return "Not learned";
  if (maxLevel !== undefined && progress.current_level >= maxLevel) return "Maximum level";
  if (progress.is_max_level && maxLevel === undefined) return "Maximum level";
  if (progress.xp_required_for_next_level == null || !Number.isFinite(progress.xp_required_for_next_level) || progress.xp_required_for_next_level <= 0 || !Number.isFinite(progress.xp_into_level)) return "XP requirement unavailable";
  return `${progress.xp_into_level.toLocaleString()} / ${progress.xp_required_for_next_level.toLocaleString()} XP`;
}
export function learningProgressPercent(progress: ProgressView, maxLevel?: number): number | null {
  if (!progress.is_unlocked) return null;
  const label = learningProgressLabel(progress,maxLevel);
  if (label === "Maximum level") return 100;
  if (label === "XP requirement unavailable" || !Number.isFinite(progress.progress_percent)) return null;
  return Math.max(0,Math.min(100,progress.progress_percent));
}
export function residencyDateLabel(start?: string | null, end?: string | null): string {
  const date = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value)) : null;
  const from = date(start), to = date(end);
  return from && to ? `${from} – ${to} (UTC, end exclusive)` : to ? `Until ${to} (UTC)` : "Residency end unavailable";
}

/** Same sanitized UTC window used by the existing attendance controls. */
export function classWindowUtcLabel(startHour: number, endHour: number): string {
  if (!Number.isFinite(startHour) || !Number.isFinite(endHour)) return "Class time unavailable";
  const start = Math.min(Math.max(Math.floor(startHour),0),23);
  const end = Math.min(Math.max(Math.floor(endHour),start+1),24);
  return `${String(start).padStart(2,"0")}:00–${String(end).padStart(2,"0")}:00 UTC`;
}
export function recordedStudyProgress(days: unknown, target: unknown): number | null {
  if (typeof days !== "number" || !Number.isFinite(days) || days < 0 ||
      typeof target !== "number" || !Number.isFinite(target) || target <= 0) return null;
  return Math.min(100,Math.round(days/target*100));
}
