// Use consecutive local midnights so DST transitions and sub-millisecond
// timestamps are included once, even on 23- or 25-hour days.
export function getBattleNewsDateRanges(now: Date) {
  const midnight = (offset: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).toISOString();
  return { yesterdayStart: midnight(-1), todayStart: midnight(0), tomorrowStart: midnight(1) };
}
