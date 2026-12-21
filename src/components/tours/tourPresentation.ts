/** Presentation only: preserve date-only tour days and never infer booked travel from gaps. */
export function validRouteCoordinates(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    typeof lng === "number" && Number.isFinite(lng) && Math.abs(lng) <= 180;
}
function calendarDay(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(date) && new Date(date).toISOString().slice(0,10) === value ? date : null;
}
export function calendarDayLabel(value: string | null | undefined): string {
  const day = calendarDay(value);
  if (day !== null) return new Intl.DateTimeFormat("en-GB", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(day);
  // Explicit timestamps are displayed as timestamps, not interpreted as date-only tour days.
  if (value && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))) return new Date(value).toLocaleString();
  return "Date unavailable";
}
export function itineraryGapDays(previous: string | null | undefined, next: string | null | undefined): number | null {
  const start = calendarDay(previous), end = calendarDay(next);
  if (start === null || end === null || end < start) return null;
  return Math.max(0,(end-start)/86400000-1);
}
