export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_SUMMARY_ROWS = 1000;

export function weeklyWindow(now = new Date()) {
  return { start: new Date(now.getTime() - WEEK_MS).toISOString(), end: now.toISOString() };
}

export interface WeeklyXpRow {
  id: string;
  xp_amount: number | null;
  skill_slug: string | null;
}

export function summarizeWeeklyXp(rows: WeeklyXpRow[]) {
  const seen = new Set<string>();
  const skills = new Set<string>();
  let xpEarned = 0;
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (typeof row.xp_amount !== "number" || !Number.isFinite(row.xp_amount) || row.xp_amount <= 0) continue;
    xpEarned += row.xp_amount;
    if (row.skill_slug?.trim()) skills.add(row.skill_slug.trim());
  }
  return { xpEarned, skillsAwardedXp: skills.size };
}

/** Never present a server-limited result as the full seven-day total. */
export function requireCompleteRows<T>(rows: T[] | null, count: number | null): T[] {
  if (!rows || count === null || count !== rows.length || count > MAX_SUMMARY_ROWS) {
    throw new Error("Weekly records could not be loaded in full.");
  }
  return rows;
}

export function requireExactCount(count: number | null): number {
  if (count === null || !Number.isSafeInteger(count) || count < 0) throw new Error("Weekly count unavailable.");
  return count;
}

export interface WeeklyCareerSummary {
  start: string;
  end: string;
  xpEarned: number | null;
  skillsAwardedXp: number | null;
  completedActivities: number | null;
  completedGigActivities: number | null;
  writingCompleted: number | null;
  achievementsUnlocked: number | null;
}
