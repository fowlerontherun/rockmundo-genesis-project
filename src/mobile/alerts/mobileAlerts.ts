import type { ScheduledActivity } from "@/hooks/useScheduledActivities";

export interface MobileAlertPreferences {
  enabled: boolean;
  messages: boolean;
  activities: boolean;
  learning: boolean;
  quietHours: boolean;
  quietStart: string;
  quietEnd: string;
}

export const defaultMobileAlertPreferences: MobileAlertPreferences = {
  enabled: false,
  messages: true,
  activities: true,
  learning: true,
  quietHours: true,
  quietStart: "22:00",
  quietEnd: "08:00",
};

export const MOBILE_ALERT_PREFERENCES_CHANGED = "rockmundo:mobile-alert-preferences";

export function alertScope(userId: string, profileId: string) {
  return `rockmundo:mobile-alerts:v1:${userId}:${profileId}`;
}

const isClock = (value: unknown): value is string =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function readMobileAlertPreferences(scope: string): MobileAlertPreferences {
  try {
    const raw = localStorage.getItem(`${scope}:preferences`);
    if (!raw) return { ...defaultMobileAlertPreferences };
    const parsed = JSON.parse(raw) as Partial<MobileAlertPreferences>;
    const result = { ...defaultMobileAlertPreferences };
    for (const key of ["enabled", "messages", "activities", "learning", "quietHours"] as const) {
      if (typeof parsed[key] === "boolean") result[key] = parsed[key];
    }
    if (isClock(parsed.quietStart)) result.quietStart = parsed.quietStart;
    if (isClock(parsed.quietEnd)) result.quietEnd = parsed.quietEnd;
    return result;
  } catch {
    return { ...defaultMobileAlertPreferences };
  }
}

export function writeMobileAlertPreferences(scope: string, preferences: MobileAlertPreferences) {
  localStorage.setItem(`${scope}:preferences`, JSON.stringify(preferences));
  window.dispatchEvent(new CustomEvent(MOBILE_ALERT_PREFERENCES_CHANGED, { detail: scope }));
}

export function isQuietTime(date: Date, start: string, end: string) {
  const minute = date.getHours() * 60 + date.getMinutes();
  const parse = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const from = parse(start);
  const to = parse(end);
  if (from === to) return false;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** A schedule item is eligible only while its start is within the next 15 minutes.
 * Date-only festival placeholders and completed/cancelled items are never reminders. */
export function activityNeedsReminder(activity: ScheduledActivity, now: Date) {
  if (activity.status !== "scheduled") return false;
  if (activity.metadata?.date_only) return false;
  const start = Date.parse(activity.scheduled_start);
  return Number.isFinite(start) && start > now.getTime() && start - now.getTime() <= 15 * 60_000;
}

type ClaimState = Record<string, number>;

/** Shared across tabs, per account and character. Only opaque IDs are stored. */
export function claimMobileAlert(scope: string, kind: string, id: string, now = Date.now()) {
  const storageKey = `${scope}:shown`;
  try {
    const state: ClaimState = JSON.parse(localStorage.getItem(storageKey) ?? "{}") || {};
    const cutoff = now - 7 * 24 * 60 * 60_000;
    const fresh = Object.fromEntries(Object.entries(state)
      .filter(([, timestamp]) => typeof timestamp === "number" && timestamp > cutoff)
      .slice(-250));
    const alertKey = `${kind}:${id}`;
    if (fresh[alertKey]) return false;
    fresh[alertKey] = now;
    localStorage.setItem(storageKey, JSON.stringify(fresh));
    return true;
  } catch {
    // Storage disabled/private mode: allow in-memory deduplication in the watcher.
    return true;
  }
}

export async function showCompanionNotification(title: string, body: string, path: string, tag: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  if (!navigator.serviceWorker) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(title, {
      body,
      tag,
      icon: "/placeholder.svg",
      data: { url: path },
    });
    return true;
  } catch (error) {
    console.warn("Mobile companion notification could not be displayed", error);
    return false;
  }
}
