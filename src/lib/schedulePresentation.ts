import type { ScheduledActivity } from "@/hooks/useScheduledActivities";

export type ScheduleViewFilter = "all" | "upcoming" | "current" | "history";
export function isCurrentScheduleActivity(activity: ScheduledActivity, now: number): boolean {
  if (activity.metadata?.date_only || activity.metadata?.projected_enrollment) return false;
  const start = Date.parse(activity.scheduled_start);
  const end = Date.parse(activity.scheduled_end);
  return (activity.status === "in_progress" || ["scheduled", "confirmed"].includes(activity.status))
    && start <= now && end > now;
}
export function filterScheduleActivities(activities: ScheduledActivity[], filter: ScheduleViewFilter, now: number) {
  return activities.filter(activity => {
    if (filter === "all") return true;
    if (filter === "current") return isCurrentScheduleActivity(activity, now);
    if (filter === "history") return ["completed", "cancelled", "missed"].includes(activity.status);
    return ["scheduled", "confirmed"].includes(activity.status) && (activity.metadata?.date_only || Date.parse(activity.scheduled_start) > now);
  }).sort((a, b) => Date.parse(a.scheduled_start) - Date.parse(b.scheduled_start));
}
export function scheduleStatusLabel(activity: ScheduledActivity, now: number) {
  if (activity.metadata?.date_only && ["scheduled", "confirmed"].includes(activity.status)) return "Time to be confirmed";
  if (activity.status === "in_progress" && Date.parse(activity.scheduled_end) <= now) return "Awaiting completion";
  if (activity.status === "scheduled" && Date.parse(activity.scheduled_end) <= now) return "Awaiting update";
  return activity.status === "in_progress" ? "In progress" : activity.status.replaceAll("_", " ");
}
