export interface CommunityGoal {
  week_start: string;
  ends_at: string;
  songwriters: number;
  supporters: number;
  songwriter_target: number;
  supporter_target: number;
}

const utcMidnight = (date: string) => Date.parse(date + "T00:00:00Z");
const isDate = (value: unknown): value is string => typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(utcMidnight(value)) &&
  new Date(utcMidnight(value)).toISOString().slice(0, 10) === value;
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function isCommunityGoal(value: unknown): value is CommunityGoal {
  if (!value || typeof value !== "object") return false;
  const g = value as Partial<CommunityGoal>;
  return isDate(g.week_start) && isDate(g.ends_at) &&
    new Date(utcMidnight(g.week_start)).getUTCDay() === 1 &&
    utcMidnight(g.ends_at) - utcMidnight(g.week_start) === 7 * 86400000 &&
    isCount(g.songwriters) && isCount(g.supporters) &&
    isCount(g.songwriter_target) && g.songwriter_target > 0 &&
    isCount(g.supporter_target) && g.supporter_target > 0;
}

export function communityGoalIsCurrent(goal: CommunityGoal, now = Date.now()) {
  return now >= utcMidnight(goal.week_start) && now < utcMidnight(goal.ends_at);
}

export function goalPercent(count: number, target: number) {
  return target > 0 ? Math.min(100, Math.max(0, count / target * 100)) : 0;
}

export function communityGoalReached(goal: CommunityGoal) {
  return goal.songwriters >= goal.songwriter_target && goal.supporters >= goal.supporter_target;
}

export const communityGoalKey = (userId?: string | null) => ["weekly-community-goal", userId];
