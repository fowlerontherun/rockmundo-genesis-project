import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useMobileDaySchedule } from "@/mobile/hooks/useMobileDaySchedule";
import {
  activityNeedsReminder,
  claimMobileAlert,
  isQuietTime,
  showCompanionNotification,
} from "./mobileAlerts";
import { useMobileAlertPreferences } from "./useMobileAlertPreferences";

type AlertEvent = { id: string };

interface AlertReadQuery extends PromiseLike<{ data: AlertEvent[] | null; error: Error | null }> {
  eq(column: string, value: string): AlertReadQuery;
  is(column: string, value: null): AlertReadQuery;
  order(column: string, options: { ascending: boolean }): AlertReadQuery;
  limit(count: number): AlertReadQuery;
}

// A narrow, read-only facade avoids expanding the enormous generated Supabase
// relation type graph. Query results still have an explicit runtime shape.
const alertReadClient = supabase as unknown as {
  from(table: "notifications" | "direct_messages" | "player_university_enrollments"):
    { select(columns: string): AlertReadQuery };
};

/** Never announce items from the initial fetch: opening the app is not a new event. */
function newIds<T extends AlertEvent>(rows: T[] | undefined, previous: Set<string> | null) {
  if (!rows) return { ids: [], seen: previous };
  const fresh = rows.filter((row) => !previous?.has(row.id)).map((row) => row.id);
  return { ids: previous ? fresh : [], seen: new Set([...(previous ?? []), ...rows.map((row) => row.id)]) };
}

/** Foreground companion alerts; background Web Push is an independent opt-in. */
export function MobileAlertWatcher() {
  const { userId, profileId } = useActiveProfile();
  const { scope, preferences } = useMobileAlertPreferences();
  const client = useQueryClient();
  const [now, setNow] = useState(() => new Date());
  const seenMessages = useRef<Set<string> | null>(null);
  const seenCourses = useRef<Set<string> | null>(null);
  const localClaims = useRef(new Set<string>());

  const active = !!scope && preferences.enabled &&
    typeof Notification !== "undefined" && Notification.permission === "granted";
  const messagesOn = active && preferences.messages;
  const learningOn = active && preferences.learning;
  const activitiesOn = active && preferences.activities;

  // A change of character/account must never inherit notification baselines.
  useEffect(() => {
    seenMessages.current = null;
    seenCourses.current = null;
    localClaims.current.clear();
  }, [scope]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const directMessages = useQuery<AlertEvent[]>({
    queryKey: ["mobile-alert-direct-messages", userId, profileId],
    enabled: messagesOn && !!userId && !!profileId,
    refetchInterval: 30_000,
    queryFn: async (): Promise<AlertEvent[]> => {
      // Canonical messages create notifications only if that conversation is
      // not muted. The legacy unlinked fallback sends no notification, so
      // observe its incoming rows separately. Never bypass conversation mutes.
      const [canonical, fallback] = await Promise.all([
        alertReadClient.from("notifications")
          .select("id, created_at")
          .eq("user_id", userId!)
          .eq("profile_id", profileId!)
          .eq("type", "direct_message")
          .order("created_at", { ascending: false })
          .limit(20),
        alertReadClient.from("direct_messages")
          .select("id, created_at")
          .eq("recipient_profile_id", profileId!)
          .is("conversation_id", null)
          .is("read_at", null)
          .is("deleted_at", null)
          .eq("moderation_state", "visible")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);
      if (canonical.error) throw canonical.error;
      if (fallback.error) throw fallback.error;
      return [
        ...(canonical.data ?? []).map((row: AlertEvent) => ({ id: `notification:${row.id}` })),
        ...(fallback.data ?? []).map((row: AlertEvent) => ({ id: `fallback:${row.id}` })),
      ];
    },
  });

  const completedCourses = useQuery<AlertEvent[]>({
    queryKey: ["mobile-alert-completed-courses", profileId],
    enabled: learningOn && !!profileId,
    refetchInterval: 30_000,
    queryFn: async (): Promise<AlertEvent[]> => {
      const { data, error } = await alertReadClient.from("player_university_enrollments")
        .select("id, actual_completion_date")
        .eq("profile_id", profileId!)
        .eq("status", "completed")
        .order("actual_completion_date", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as AlertEvent[];
    },
  });

  useEffect(() => {
    if (!messagesOn || !profileId) { seenMessages.current = null; return; }
    const channel = supabase.channel(`mobile-alert-dm-${profileId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "direct_messages",
        filter: `recipient_profile_id=eq.${profileId}`,
      }, () => void client.invalidateQueries({ queryKey: ["mobile-alert-direct-messages", userId, profileId] }))
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "notifications",
        filter: `user_id=eq.${userId}`,
      }, () => void client.invalidateQueries({ queryKey: ["mobile-alert-direct-messages", userId, profileId] }))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [client, messagesOn, profileId, userId]);

  useEffect(() => {
    if (!learningOn || !profileId) { seenCourses.current = null; return; }
    const channel = supabase.channel(`mobile-alert-learning-${profileId}`)
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "player_university_enrollments",
        filter: `profile_id=eq.${profileId}`,
      }, () => void client.invalidateQueries({ queryKey: ["mobile-alert-completed-courses", profileId] }))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [client, learningOn, profileId]);

  const today = useMobileDaySchedule(now, activitiesOn ? userId : null, activitiesOn ? profileId : null);

  const announce = useCallback((kind: string, id: string, title: string, body: string, path: string) => {
    if (!scope || !active || (preferences.quietHours && isQuietTime(new Date(), preferences.quietStart, preferences.quietEnd))) return;
    const key = `${kind}:${id}`;
    if (localClaims.current.has(key)) return;
    localClaims.current.add(key);
    if (!claimMobileAlert(scope, kind, id)) return;
    // Match the background worker's tag for canonical DMs, legacy DMs and
    // courses so an open PWA doesn't leave two simultaneous OS notifications.
    const pushId = kind === "message" && id.startsWith("notification:") ? id.slice("notification:".length)
      : kind === "message" && id.startsWith("fallback:") ? `legacy:${id.slice("fallback:".length)}` : id;
    void showCompanionNotification(title, body, path, `rockmundo-${kind}-${pushId}`);
  }, [scope, active, preferences]);

  useEffect(() => {
    if (!messagesOn || !directMessages.isSuccess) return;
    const next = newIds(directMessages.data, seenMessages.current);
    seenMessages.current = next.seen;
    if (next.ids.length) announce("message", next.ids[0], "New RockMundo message", "A friend sent you a private message.", "/mobile/chat?room=friends");
  }, [messagesOn, directMessages.data, directMessages.isSuccess, announce]);

  useEffect(() => {
    if (!learningOn || !completedCourses.isSuccess) return;
    const next = newIds(completedCourses.data, seenCourses.current);
    seenCourses.current = next.seen;
    if (next.ids.length) announce("course", next.ids[0], "Course completed", "Your university course has finished. View your learning progress.", "/mobile/education");
  }, [learningOn, completedCourses.data, completedCourses.isSuccess, announce]);

  useEffect(() => {
    if (!activitiesOn || today.offline || today.isError || today.isFetching || today.isLoading || !today.coreScheduleAvailable) return;
    const eligible = today.data.filter((activity) => activityNeedsReminder(activity, now));
    for (const activity of eligible.slice(0, 3)) {
      announce("activity", `${activity.activity_type}:${activity.id}:${activity.scheduled_start}`, "Activity starting soon", `${activity.title} starts within 15 minutes.`, "/mobile");
    }
  }, [activitiesOn, today.data, today.offline, today.isError, today.isFetching, today.isLoading, today.coreScheduleAvailable, now, announce]);

  return null;
}
