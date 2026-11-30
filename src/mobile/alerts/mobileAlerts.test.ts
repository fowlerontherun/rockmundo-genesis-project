import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledActivity } from "@/hooks/useScheduledActivities";
import {
  activityNeedsReminder,
  alertScope,
  claimMobileAlert,
  defaultMobileAlertPreferences,
  isQuietTime,
  readMobileAlertPreferences,
  showCompanionNotification,
  writeMobileAlertPreferences,
} from "./mobileAlerts";

beforeEach(() => localStorage.clear());

describe("mobile companion alert preferences", () => {
  it("defaults to off and isolates every account and character", () => {
    const first = alertScope("account-a", "guitarist");
    const second = alertScope("account-a", "drummer");
    const third = alertScope("account-b", "guitarist");
    expect(readMobileAlertPreferences(first).enabled).toBe(false);
    writeMobileAlertPreferences(first, { ...defaultMobileAlertPreferences, enabled: true, messages: false });
    expect(readMobileAlertPreferences(first)).toMatchObject({ enabled: true, messages: false });
    expect(readMobileAlertPreferences(second).enabled).toBe(false);
    expect(readMobileAlertPreferences(third).enabled).toBe(false);
  });

  it("rejects malformed stored options and times", () => {
    const scope = alertScope("a", "b");
    localStorage.setItem(`${scope}:preferences`, JSON.stringify({ enabled: "yes", messages: null, quietStart: "99:99", quietEnd: "11:20" }));
    expect(readMobileAlertPreferences(scope)).toMatchObject({ enabled: false, messages: true, quietStart: "22:00", quietEnd: "11:20" });
    localStorage.setItem(`${scope}:preferences`, "not JSON");
    expect(readMobileAlertPreferences(scope).enabled).toBe(false);
  });

  it("applies overnight quiet hours in device local time and supports equal endpoints", () => {
    const at = (hour: number, minute: number) => new Date(2026, 10, 30, hour, minute);
    expect(isQuietTime(at(23, 0), "22:00", "08:00")).toBe(true);
    expect(isQuietTime(at(7, 59), "22:00", "08:00")).toBe(true);
    expect(isQuietTime(at(8, 0), "22:00", "08:00")).toBe(false);
    expect(isQuietTime(at(13, 0), "11:30", "14:00")).toBe(true);
    expect(isQuietTime(at(9, 0), "09:00", "09:00")).toBe(false);
  });

  it("sends activity reminders only for real, scheduled, imminent starts", () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const activity = { id: "x", status: "scheduled", scheduled_start: "2026-11-30T12:15:00.000Z", activity_type: "gig", metadata: {} } as ScheduledActivity;
    expect(activityNeedsReminder(activity, now)).toBe(true);
    expect(activityNeedsReminder({ ...activity, scheduled_start: "2026-11-30T12:16:00.000Z" }, now)).toBe(false);
    expect(activityNeedsReminder({ ...activity, scheduled_start: "2026-11-30T12:00:00.000Z" }, now)).toBe(false);
    expect(activityNeedsReminder({ ...activity, status: "completed" }, now)).toBe(false);
    expect(activityNeedsReminder({ ...activity, metadata: { date_only: true } }, now)).toBe(false);
  });

  it("deduplicates notifications across reloads while preserving other characters", () => {
    const scope = alertScope("a", "b");
    expect(claimMobileAlert(scope, "message", "id", 100_000_000_000)).toBe(true);
    expect(claimMobileAlert(scope, "message", "id", 100_000_000_500)).toBe(false);
    expect(claimMobileAlert(scope, "course", "id", 100_000_000_500)).toBe(true);
    expect(claimMobileAlert(alertScope("a", "c"), "message", "id", 100_000_000_500)).toBe(true);
    expect(claimMobileAlert(scope, "message", "id", 100_000_000_000 + 8 * 86_400_000)).toBe(true);
  });

  it("uses the service worker for phone notifications and never prompts for permission", async () => {
    const display = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn();
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: request });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true, value: { ready: Promise.resolve({ showNotification: display }) },
    });
    expect(await showCompanionNotification("New message", "Private message received", "/mobile/chat?room=friends", "dm-1")).toBe(true);
    expect(display).toHaveBeenCalledWith("New message", expect.objectContaining({
      body: "Private message received", tag: "dm-1", data: { url: "/mobile/chat?room=friends" },
    }));
    expect(request).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
