/** Match the city's calendar date used by server-side attendance processors. */
export function educationLocalDay(date: Date, timezone?: string | null): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "UTC",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date);
    const field = (type: string) => parts.find((part) => part.type === type)?.value || "";
    const formatted = field("year") + "-" + field("month") + "-" + field("day");
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  } catch {
    // An invalid timezone must not turn another character's date into "today".
  }
  return date.toISOString().slice(0, 10);
}

/** UTC instant of the first minute of a local calendar day, including DST changes. */
export function educationDayStart(day: string, timezone?: string | null): Date {
  const anchor = Date.parse(day + "T00:00:00Z");
  if (!Number.isFinite(anchor)) throw new Error("Invalid education date");
  let low = Math.floor((anchor - 36 * 3600000) / 60000);
  let high = Math.ceil((anchor + 36 * 3600000) / 60000);
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (educationLocalDay(new Date(mid * 60000), timezone) < day) low = mid + 1;
    else high = mid;
  }
  return new Date(low * 60000);
}
export function previousEducationDay(day: string): string {
  return new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
}
