import { gigDisplayStatus } from '@/utils/gigDisplayStatus';
import type { CompanionGig } from "../band/mobileBandSnapshot";

export function countdownToGig(gig: Pick<CompanionGig, "scheduled_date" | "status" | "scheduled_end" | "result_ready_at">, now: Date): string {
  const status = gigDisplayStatus(gig, now.getTime());
  if (status === "processing_outcome") return "Processing results";
  if (status === "in_progress") return "Show in progress";
  const minutes = Math.ceil((Date.parse(gig.scheduled_date) - now.getTime()) / 60_000);
  if (!Number.isFinite(minutes)) return "Start time unavailable";
  if (minutes <= 0) return "Scheduled start has passed";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return days > 0 ? `${days}d ${hours}h until show` : hours > 0 ? `${hours}h ${mins}m until show` : `${mins}m until show`;
}

export function venueLocalTime(value: string, timezone?: string | null): { label: string; source: string } {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { label: "Time unavailable", source: "" };
  try {
    return {
      label: new Intl.DateTimeFormat("en-GB", {
        weekday: "short", day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZone: timezone || undefined, timeZoneName: "short",
      }).format(date),
      source: timezone ? "Venue local time" : "Device time (venue timezone unavailable)",
    };
  } catch {
    return { label: date.toLocaleString("en-GB"), source: "Device time (venue timezone unavailable)" };
  }
}

/** Make a reminder-only event; the performance duration is not known. */
export function gigCalendarReminder(gig: CompanionGig, bandName: string): string {
  const escapeIcs = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, (character) => `\\${character}`);
  const start = new Date(gig.scheduled_date);
  if (!Number.isFinite(start.getTime())) throw new Error("Invalid gig start time");
  const stamp = start.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const created = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const venue = [gig.venues?.name, gig.venues?.cities?.name].filter(Boolean).join(", ");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RockMundo//Gig Day Companion//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", `UID:rockmundo-gig-${gig.id}@rockmundo`, `DTSTAMP:${created}`, `DTSTART:${stamp}`,
    "DURATION:PT0S", "TRANSP:TRANSPARENT", `SUMMARY:${escapeIcs(`Gig start: ${bandName}`)}`,
    `LOCATION:${escapeIcs(venue)}`, "DESCRIPTION:Performance start reminder. Confirm booking and setlist details in RockMundo desktop.",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Your RockMundo gig is tomorrow", "TRIGGER:-P1D", "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Your RockMundo gig starts in one hour", "TRIGGER:-PT1H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
