import { describe, expect, it } from "vitest";
import type { ActivityFeedRow, SkillProgressRow } from "@/hooks/useGameData";
import type { ScheduledActivity } from "@/hooks/useScheduledActivities";
import { closestBriefingSkill, latestBriefingOutcome, nextBriefingActivity } from "./dailyBriefing";

const time = "2026-11-30T12:00:00.000Z";
const sample = (id: string, start: string, end: string, status: ScheduledActivity["status"] = "scheduled", dateOnly = false) => ({
  id, user_id: "user", profile_id: "profile", activity_type: "skill_practice" as const,
  scheduled_start: start, scheduled_end: end, status, metadata: { date_only: dateOnly }, title: id,
});

describe("read-only mobile daily briefing selections", () => {
  it("picks a still-running event before later ones and excludes expired or date-only entries", () => {
    const rows = [
      sample("later", "2026-11-30T16:00:00Z", "2026-11-30T17:00:00Z"),
      sample("done", "2026-11-30T09:00:00Z", "2026-11-30T10:00:00Z", "completed"),
      sample("current", "2026-11-30T11:30:00Z", "2026-11-30T12:30:00Z", "in_progress"),
      sample("all-day", "2026-11-30T08:00:00Z", "2026-11-30T23:00:00Z", "scheduled", true),
    ];
    expect(nextBriefingActivity(rows, new Date(time))?.id).toBe("current");
    expect(nextBriefingActivity(rows, new Date("2026-11-30T13:00:00Z"))?.id).toBe("later");
    expect(nextBriefingActivity(rows, new Date("2026-11-30T18:00:00Z"))).toBeNull();
  });

  it("only spotlights unlocked, progressing skills rather than locked or completed tiers", () => {
    const rows = [
      { skill_slug: "basic_guitar", current_level: 2, current_xp: 80, required_xp: 100 },
      { skill_slug: "mastery_drums", current_level: 0, current_xp: 95, required_xp: 100 },
      { skill_slug: "basic_bass", current_level: 5, current_xp: 100, required_xp: null, is_max_level: true },
      { skill_slug: "basic_piano", current_level: 1, current_xp: 30, required_xp: 100 },
    ] as SkillProgressRow[];
    expect(closestBriefingSkill(rows)?.slug).toBe("basic_guitar");
    expect(Math.round(closestBriefingSkill(rows)!.progress_percent)).toBe(80);
    expect(closestBriefingSkill([])).toBeNull();
  });

  it("finds the newest authoritative character feed entry without changing data", () => {
    const rows = [
      { id: "older", created_at: "2026-11-29T08:00:00Z", message: "Old result" },
      { id: "newer", created_at: "2026-11-30T10:00:00Z", message: "New result" },
    ] as ActivityFeedRow[];
    const original = [...rows];
    expect(latestBriefingOutcome(rows)?.id).toBe("newer");
    expect(rows).toEqual(original);
    expect(latestBriefingOutcome([])).toBeNull();
  });
});
