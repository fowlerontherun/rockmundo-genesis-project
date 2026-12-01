export function nextWholeHour(now = new Date()) {
  const value = new Date(now.getTime());
  value.setHours(value.getHours() + 1, 0, 0, 0);
  return value;
}

export function tomorrowMorning(now = new Date()) {
  const value = new Date(now.getTime());
  value.setDate(value.getDate() + 1);
  value.setHours(9, 0, 0, 0);
  return value;
}

const lastPracticeKey = (profileId: string) => `rockmundo.mobile.last-practice.${profileId}`;

export function readLastPractice(profileId?: string | null): string {
  if (!profileId) return "";
  try { return localStorage.getItem(lastPracticeKey(profileId)) ?? ""; } catch { return ""; }
}

export function rememberPractice(profileId: string, slug: string) {
  try { localStorage.setItem(lastPracticeKey(profileId), slug); } catch { /* Storage is optional. */ }
}
