import { describe, expect, it } from "vitest";
import type { ScheduledActivity } from "@/hooks/useScheduledActivities";
import type { InboxMessage } from "@/hooks/useInbox";
import { filterScheduleActivities, isCurrentScheduleActivity, scheduleStatusLabel } from "./schedulePresentation";
import { filterInboxView, needsInboxAttention } from "./inboxPresentation";

const now = Date.parse("2026-12-14T12:00:00Z");
const activity = (overrides: Partial<ScheduledActivity> = {}) => ({
  id: "a", status: "scheduled", scheduled_start: "2026-12-14T11:00:00Z", scheduled_end: "2026-12-14T13:00:00Z", ...overrides,
} as ScheduledActivity);
const message = (overrides: Partial<InboxMessage> = {}) => ({
  title: "Gig offer", message: "Manchester", category: "system", priority: "normal", is_read: false, action_type: null, expires_at: null, ...overrides,
} as InboxMessage);

describe("schedule presentation", () => {
  it("does not treat expired in-progress bookings as current", () => {
    const stale = activity({ status: "in_progress", scheduled_end: "2026-12-14T11:30:00Z" });
    expect(isCurrentScheduleActivity(stale, now)).toBe(false);
    expect(scheduleStatusLabel(stale, now)).toBe("Awaiting completion");
  });
  it("does not treat date-only or projected classes as active bookings", () => {
    expect(isCurrentScheduleActivity(activity({ metadata: { date_only: true } }), now)).toBe(false);
    expect(isCurrentScheduleActivity(activity({ metadata: { projected_enrollment: true } }), now)).toBe(false);
  });
  it("keeps history separate from current bookings", () => {
    expect(filterScheduleActivities([activity(), activity({ status: "completed" })], "history", now)).toHaveLength(1);
  });
});
describe("inbox presentation", () => {
  it("retains read decisions and excludes expired actions", () => {
    expect(needsInboxAttention(message({ is_read: true, action_type: "gig_absence_decision" }), now)).toBe(true);
    expect(needsInboxAttention(message({ action_type: "gig_absence_decision", expires_at: "2026-12-13T00:00:00Z" }), now)).toBe(false);
  });
  it("combines unread and text filters", () => {
    expect(filterInboxView([message(), message({ is_read: true })], "unread", "manchester", now)).toHaveLength(1);
  });
});
