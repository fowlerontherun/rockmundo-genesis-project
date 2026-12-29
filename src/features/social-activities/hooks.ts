import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { completeSocialActivity, respondSocialActivity } from "./service";

export interface SocialActivityParticipant {
  activity_id: string;
  profile_id: string;
  response: string;
  attended: boolean;
  profiles?: { id: string; username: string | null; display_name: string | null } | null;
}

export interface SocialActivityDetailRow {
  id: string;
  activity_type: string;
  host_player_id: string;
  band_id: string | null;
  title: string;
  description: string | null;
  status: string;
  quality?: string | null;
  start_at: string;
  end_at: string;
  duration_minutes: number;
  cost_payer: string;
  estimated_cost: number | null;
  visibility: string;
  completed_at: string | null;
  social_activity_participants?: SocialActivityParticipant[];
}

const ACTIVITY_SELECT = `
  id, activity_type, host_player_id, band_id, title, description, status, quality,
  start_at, end_at, duration_minutes, cost_payer, estimated_cost, visibility, completed_at,
  mine:social_activity_participants!inner(profile_id),
  social_activity_participants(activity_id, profile_id, response, attended)
`;

// The account can own several characters. Scope before pagination and again
// before loading names. The create RPC inserts an accepted row for the host.
function activityQuery(profileId: string) {
  return supabase.from("social_activities").select(ACTIVITY_SELECT).eq("mine.profile_id", profileId);
}

async function withNames(rows: SocialActivityDetailRow[], profileId: string) {
  const visible = rows.filter(row => row.host_player_id === profileId ||
    row.social_activity_participants?.some(p => p.profile_id === profileId));
  const ids = [...new Set(visible.flatMap(row => row.social_activity_participants?.map(p => p.profile_id) ?? []))];
  if (!ids.length) return visible;
  const { data, error } = await supabase.from("profiles").select("id, username, display_name").in("id", ids);
  // A name lookup failure must not prevent a response or completion.
  const names = new Map((error ? [] : data ?? []).map(profile => [profile.id, profile]));
  return visible.map(row => ({
    ...row,
    social_activity_participants: row.social_activity_participants?.map(p => ({ ...p, profiles: names.get(p.profile_id) })),
  }));
}

export function useActivityClock(rows: SocialActivityDetailRow[]) {
  const [, refresh] = useState(0);
  const now = Date.now();
  const next = rows.reduce((earliest, row) => {
    if (row.status !== "scheduled") return earliest;
    const start = Date.parse(row.start_at), end = Date.parse(row.end_at);
    return Math.min(earliest, start > now ? start : end > now ? end : Infinity);
  }, Infinity);
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), Math.min(2147483647, Math.max(0, next - Date.now())));
    return () => window.clearTimeout(timer);
  }, [next, now]);
  return now;
}

export function useSocialActivities() {
  const { profileId } = useActiveProfile();

  return useQuery({
    queryKey: ["social-activities", profileId],
    enabled: !!profileId,
    staleTime: 30_000,
    queryFn: async () => {
      if (!profileId) return [];
      // A long history must not crowd invitations out of the first page.
      const [scheduled, history] = await Promise.all([
        activityQuery(profileId).eq("status", "scheduled").order("start_at").limit(200),
        activityQuery(profileId).eq("status", "completed").order("end_at", { ascending: false }).limit(50),
      ]);
      if (scheduled.error) throw scheduled.error;
      if (history.error) throw history.error;
      return withNames([...(scheduled.data ?? []), ...(history.data ?? [])], profileId);
    },
  });
}

export function useSocialActivity(activityId?: string) {
  const { profileId } = useActiveProfile();

  return useQuery({
    queryKey: ["social-activity", activityId, profileId],
    enabled: !!activityId && !!profileId,
    queryFn: async () => {
      if (!profileId || !activityId) return null;
      const { data, error } = await activityQuery(profileId)
        .eq("id", activityId)
        .maybeSingle();
      if (error) throw error;
      return data ? (await withNames([data], profileId))[0] ?? null : null;
    },
  });
}

export function useSocialActivityActions() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["social-activities"] });
    queryClient.invalidateQueries({ queryKey: ["social-activity"] });
    queryClient.invalidateQueries({ queryKey: ["scheduled-activities"] });
  };

  const respond = useMutation({
    mutationFn: ({ activityId, response }: { activityId: string; response: "accepted" | "declined" | "cancelled" }) =>
      respondSocialActivity(activityId, response),
    onSuccess: (_data, variables) => {
      invalidate();
      toast.success(
        variables.response === "accepted"
          ? "Invitation accepted."
          : variables.response === "declined"
            ? "Invitation declined."
            : "Activity cancelled."
      );
    },
    onError: (error: Error) => toast.error(error.message || "Could not update the invitation"),
  });

  const complete = useMutation({
    mutationFn: (activityId: string) => completeSocialActivity(activityId),
    onSuccess: () => {
      invalidate();
      toast.success("Activity completed — outcomes have been applied.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not complete the activity"),
  });

  return { respond, complete };
}

export function categorizeSocialActivities(rows: SocialActivityDetailRow[], profileId: string | null, now = Date.now()) {
  const myEntry = (row: SocialActivityDetailRow) =>
    row.social_activity_participants?.find((p) => p.profile_id === profileId) ?? null;

  const scheduled = rows.filter(row => row.status === "scheduled");
  const future = scheduled.filter(row => Date.parse(row.start_at) > now);
  const invitations = future.filter(
    (row) => myEntry(row)?.response === "pending"
  );
  const hosting = future.filter(row => row.host_player_id === profileId);
  const upcoming = scheduled.filter(row => Date.parse(row.end_at) > now &&
    (row.host_player_id === profileId || myEntry(row)?.response === "accepted"));
  const readyToComplete = scheduled.filter(row => row.host_player_id === profileId && Date.parse(row.end_at) <= now);
  const completed = rows
    .filter((row) => row.status === "completed")
    .sort((a, b) => new Date(b.end_at).getTime() - new Date(a.end_at).getTime());
  const bandActivities = scheduled.filter(row => !!row.band_id && Date.parse(row.end_at) > now);

  return { invitations, hosting, upcoming, readyToComplete, completed, bandActivities };
}
