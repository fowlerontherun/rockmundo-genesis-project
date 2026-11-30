import type { ActivityFeedRow, SkillProgressRow } from "@/hooks/useGameData";
import type { ScheduledActivity } from "@/hooks/useScheduledActivities";
import { getSkillDisplayProgress } from "@/utils/skillProgressDisplay";

/** The briefing is only a read-only projection of existing game records. */
export function nextBriefingActivity(activities: ScheduledActivity[], now: Date): ScheduledActivity | null {
  const instant = now.getTime();
  return activities
    .filter((activity) => {
      const start = Date.parse(activity.scheduled_start);
      const end = Date.parse(activity.scheduled_end);
      return (activity.status === "scheduled" || activity.status === "in_progress") &&
        String(activity.metadata?.date_only) !== "true" && Number.isFinite(start) && Number.isFinite(end) &&
        end > instant;
    })
    .sort((left, right) => Date.parse(left.scheduled_start) - Date.parse(right.scheduled_start))[0] ?? null;
}

export function closestBriefingSkill(skills: SkillProgressRow[]) {
  return skills
    .map((skill) => ({ slug: skill.skill_slug, ...getSkillDisplayProgress(skill as Record<string, unknown>) }))
    .filter((skill) => skill.current_level > 0 && skill.is_unlocked &&
      !skill.is_max_level && skill.xp_required_for_next_level !== null)
    .sort((left, right) => right.progress_percent - left.progress_percent)[0] ?? null;
}

export function latestBriefingOutcome(activities: ActivityFeedRow[]): ActivityFeedRow | null {
  return activities
    .filter((activity) => Number.isFinite(Date.parse(activity.created_at ?? "")))
    .sort((left, right) => Date.parse(right.created_at ?? "") - Date.parse(left.created_at ?? ""))[0] ?? null;
}
