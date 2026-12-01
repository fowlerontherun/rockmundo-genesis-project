import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { MAX_SUMMARY_ROWS, requireCompleteRows, requireExactCount, summarizeWeeklyXp, weeklyWindow, type WeeklyCareerSummary } from "./weeklyCareerSummary";

async function readSection<T>(load: () => Promise<T>): Promise<T | null> {
  try { return await load(); } catch { return null; }
}

/** Read only the current character, with one common rolling window for all sources. */
export function useWeeklyCareerSummary(userId: string, profileId: string) {
  return useQuery({
    queryKey: ["mobile-weekly-career", userId, profileId],
    enabled: Boolean(userId && profileId),
    staleTime: 60_000,
    queryFn: async (): Promise<WeeklyCareerSummary> => {
      const { start, end } = weeklyWindow();
      const completedQuery = () => supabase.from("player_scheduled_activities")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("profile_id", profileId)
        .eq("status", "completed").gte("completed_at", start).lt("completed_at", end);
      const [xp, completedActivities, completedGigActivities, writingCompleted, achievementsUnlocked] = await Promise.all([
        readSection(async () => {
          const { data, count, error } = await supabase.from("experience_ledger")
            .select("id,xp_amount,skill_slug", { count: "exact" })
            .eq("user_id", userId).eq("profile_id", profileId).gt("xp_amount", 0)
            .gte("created_at", start).lt("created_at", end).order("id").limit(MAX_SUMMARY_ROWS);
          if (error) throw error;
          return summarizeWeeklyXp(requireCompleteRows(data, count));
        }),
        readSection(async () => {
          const { count, error } = await completedQuery();
          if (error) throw error;
          return requireExactCount(count);
        }),
        readSection(async () => {
          const { count, error } = await completedQuery().in("activity_type", ["gig", "festival_performance"]);
          if (error) throw error;
          return requireExactCount(count);
        }),
        readSection(async () => {
          const { count, error } = await supabase.from("songwriting_projects")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId).eq("profile_id", profileId)
            .in("status", ["completed", "converted"])
            .gte("writing_completed_at", start).lt("writing_completed_at", end);
          if (error) throw error;
          return requireExactCount(count);
        }),
        readSection(async () => {
          const { data, count, error } = await supabase.from("player_achievements")
            .select("achievement_id", { count: "exact" })
            .eq("user_id", userId).eq("profile_id", profileId)
            .gte("unlocked_at", start).lt("unlocked_at", end).order("id").limit(MAX_SUMMARY_ROWS);
          if (error) throw error;
          return new Set(requireCompleteRows(data, count).map((row) => row.achievement_id)).size;
        }),
      ]);
      return { start, end, xpEarned: xp?.xpEarned ?? null, skillsAwardedXp: xp?.skillsAwardedXp ?? null,
        completedActivities, completedGigActivities, writingCompleted, achievementsUnlocked };
    },
  });
}
