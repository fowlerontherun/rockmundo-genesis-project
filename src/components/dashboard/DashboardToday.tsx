import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { useDashboardHeroData } from "./DashboardHero";
import { useBriefing } from "./useBriefing";
import { TodayBoard, type BoardProps } from "./TodayBoard";

type Props = Pick<BoardProps, "artist" | "objectives"> & {
  profileId: string;
  userId: string;
  memberships: Pick<ReturnType<typeof useDashboardHeroData>["memberships"], "data" | "isPending" | "isError">;
};

function useRows<T>(
  key: unknown[],
  request: () => PromiseLike<{ data: T[] | null; error: unknown }>,
  enabled = true,
) {
  return useQuery({
    queryKey: ["dashboard-today", ...key],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await request();
      if (error) throw error;
      return data ?? [];
    },
  });
}

function state(query: { isPending: boolean; isError: boolean }) {
  return query.isError ? "Unavailable" : query.isPending ? "Loading…" : undefined;
}

export function DashboardToday({ profileId, userId, memberships, ...props }: Props) {
  const ids = memberships.data ?? [];
  const bandKey = [profileId, ids];
  const bands = useRows(
    ["bands", ...bandKey],
    () => supabase.from("bands").select("id,name,primary_genre,logo_url").in("id", ids).order("name"),
    !!ids.length,
  );
  const gigs = useRows(
    ["gigs", ...bandKey],
    () =>
      supabase
        .from("gigs")
        .select("band_id,scheduled_date,tickets_sold,venues!gigs_venue_id_fkey(name,capacity)")
        .in("band_id", ids)
        .eq("status", "scheduled")
        .gte("scheduled_date", new Date().toISOString())
        .order("scheduled_date")
        .limit(1),
    !!ids.length,
  );
  const sessions = useRows(["sessions", ...bandKey], () => {
    const query = supabase
      .from("recording_sessions")
      .select("scheduled_start,scheduled_end,status,songs!recording_sessions_song_id_fkey(title)")
      .in("status", ["scheduled", "in_progress"])
      .order("status")
      .order("scheduled_start")
      .limit(1);
    return ids.length
      ? query.or(`profile_id.eq.${profileId},band_id.in.(${ids.join(",")})`)
      : query.eq("profile_id", profileId);
  }, !memberships.isPending);
  const skills = useRows(["skills", profileId], () =>
    supabase
      .from("skill_progress")
      .select("skill_slug,current_level")
      .eq("profile_id", profileId)
      .order("current_level", { ascending: false, nullsFirst: false })
      .limit(3),
  );
  const contacts = useRows(["contacts", profileId], () =>
    supabase
      .from("character_relationships")
      .select("entity_b_name,trust_score")
      .eq("entity_a_id", profileId)
      .order("last_interaction_at", { ascending: false, nullsFirst: false })
      .limit(3),
  );
  const briefing = useBriefing(profileId, userId);
  const gig = gigs.data?.[0];
  const band = bands.data?.find((b) => b.id === gig?.band_id) ?? bands.data?.[0];
  const pending = state(memberships);
  return (
    <TodayBoard
      {...props}
      band={band}
      gig={gig}
      session={sessions.data?.[0]}
      skills={skills.data}
      contacts={contacts.data}
      events={briefing.data?.activities}
      news={briefing.data?.worldNews}
      messages={{
        band:
          pending ?? (ids.length ? (state(bands) ?? (!band ? "Band unavailable" : undefined)) : undefined),
        gig: pending ?? (ids.length ? state(gigs) : undefined),
        session: state(sessions) ?? (memberships.isError ? "Band sessions unavailable" : undefined),
        skills: state(skills),
        contacts: state(contacts),
        events: state(briefing) ?? (briefing.data?.scheduleError ? "Unavailable" : undefined),
        news: state(briefing) ?? (briefing.data?.newsError ? "Unavailable" : undefined),
      }}
    />
  );
}
