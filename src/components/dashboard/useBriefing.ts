import { uiV2Class } from "@/config/uiV2";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchWorldNews } from "@/lib/api/worldNews";
import { fetchUnreadCharacterNotifications } from "@/lib/unreadNotifications";
import { addDays } from "date-fns";

const dateOnly = (date: Date) => date.toISOString().split("T")[0];

export function useBriefing(profileId?: string, userId?: string) {
  return useQuery({
    queryKey: ["todays-briefing", userId, profileId],
    enabled: !!userId && !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const now = new Date();
      const inSevenDays = addDays(now, 7);
      const thirtyDaysAgo = addDays(now, -30);
      const today = dateOnly(now);

      const bandIdsResult = await supabase
        .from("band_members")
        .select("band_id")
        .eq("profile_id", profileId)
        .eq("member_status", "active");
      if (bandIdsResult.error) throw bandIdsResult.error;
      const bandIds = (bandIdsResult.data ?? []).map((row: any) => row.band_id).filter(Boolean);

      const [activitiesResult, inboxResult, notificationsResult, releasesResult, activityLogResult, chartResult, worldNews] = await Promise.all([
        supabase
          .from("player_scheduled_activities")
          .select("id, title, activity_type, scheduled_start, location, status, linked_recording_id")
          .eq("profile_id", profileId)
          .in("status", ["scheduled", "in_progress"])
          .gte(uiV2Class ? "scheduled_end" : "scheduled_start", now.toISOString())
          .lte("scheduled_start", inSevenDays.toISOString())
          .order("scheduled_start", { ascending: true })
          .limit(4),
        supabase
          .from("player_inbox")
          .select("metadata")
          .eq("user_id", userId)
          .eq("is_read", false)
          .eq("is_archived", false),
        fetchUnreadCharacterNotifications<any>(userId, profileId, "id, user_id, profile_id, category, type, title, message, action_path, metadata, read_at, created_at")
          .then((data) => ({ data, error: null }))
          .catch((error) => ({ data: [] as any[], error })),
        supabase
          .from("song_releases")
          .select("id, release_date, release_type, platform_name, total_streams, band_id, user_id")
          .gte("release_date", today)
          .lte("release_date", dateOnly(inSevenDays))
          .order("release_date", { ascending: true })
          .limit(4),
        bandIds.length > 0
          ? supabase
              .from("game_activity_logs")
              .select("id, description, created_at, band_id")
              .in("band_id", bandIds)
              .gte("created_at", thirtyDaysAgo.toISOString())
              .order("created_at", { ascending: false })
              .limit(2)
          : Promise.resolve({ data: [], error: null }),
        bandIds.length > 0
          ? (supabase as any)
              .from("chart_entries")
              .select("id, rank, trend, trend_change, chart_date, country, song_id, songs(title, band_id, user_id)")
              .eq("chart_date", today)
              .order("rank", { ascending: true })
              .limit(20)
          : Promise.resolve({ data: [], error: null }),
        fetchWorldNews(6).catch(() => null),
      ]);

      // Individual section failures shouldn't blank the whole briefing.
      [activitiesResult, inboxResult, notificationsResult, releasesResult, activityLogResult, chartResult]
        .filter((result: any) => result?.error)
        .forEach((result: any) => console.warn("[TodaysBriefing] section failed:", result.error));

      return {
        partialFailure: [activitiesResult, inboxResult, notificationsResult, releasesResult, activityLogResult, chartResult].some((result: any) => Boolean(result?.error)),
        scheduleError: !!activitiesResult.error,
        activities: activitiesResult.data ?? [],
        unreadInbox: (inboxResult.data ?? []).filter((row: any) =>
          row?.metadata?.profile_id === profileId || row?.metadata?.scope === "account"
        ).length,
        unreadNotifications: notificationsResult.data.length,
        notificationPreviews: notificationsResult.data.slice(0, 5),
        releases: (releasesResult.data ?? []).filter((release: any) =>
          release.user_id === userId || (release.band_id && bandIds.includes(release.band_id))
        ),
        bandActivity: activityLogResult.data ?? [],
        chartEntries: (chartResult.data ?? []).filter((entry: any) => {
          const song = Array.isArray(entry.songs) ? entry.songs[0] : entry.songs;
          return song?.user_id === userId || (song?.band_id && bandIds.includes(song.band_id));
        }),
        newsError: worldNews === null,
        worldNews: worldNews ?? [],
      };
    },
  });
}
