import { useQueries, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Exact, head-only counts avoid downloading capped lists merely to show a total.
const companyCounts = {
  jobs: "company_vacancies",
  operations: "company_inventory",
  services: "company_services",
  shares: "company_shareholders",
  contracts: "company_service_contracts",
  events: "company_events",
  news: "company_news_events",
  growth: "company_goals",
} as const;
const companyPrefixes: Record<keyof typeof companyCounts, string> = {
  jobs: "company-vacancies", operations: "company-inventory", services: "company-services",
  shares: "company-shareholders", contracts: "company-service-contracts", events: "company-events",
  news: "company-news", growth: "company-goals",
};

export function panelValue(query: { isError: boolean; isPending: boolean; data?: number | null }, suffix: string) {
  if (query.isError) return "Unavailable";
  if (query.isPending) return "Loading…";
  return query.data == null ? "Unavailable" : `${query.data.toLocaleString()} ${suffix}`;
}

export function useCompanySectionCounts(companyId?: string) {
  const keys = Object.keys(companyCounts) as (keyof typeof companyCounts)[];
  const queries = useQueries({
    queries: keys.map(key => ({
      queryKey: [companyPrefixes[key], companyId, "section-count"],
      enabled: !!companyId,
      staleTime: 60_000,
      queryFn: async () => {
        let query = supabase.from(companyCounts[key]).select("id", { count: "exact", head: true }).eq("company_id", companyId!);
        if (key === "contracts") query = query.filter("status", "eq", "active");
        if (key === "news") query = query.filter("is_hidden", "eq", false);
        if (key === "operations" || key === "services") query = query.filter("is_active", "eq", true);
        const { count, error } = await query;
        if (error) throw error;
        return count;
      },
    })),
  });
  return Object.fromEntries(keys.map((key, index) => [key, queries[index]])) as Record<keyof typeof companyCounts, (typeof queries)[number]>;
}

export function useDashboardSectionData(profileId?: string) {
  const day = new Date().toDateString();
  const schedule = useQuery({
    queryKey: ["scheduled-activities", "section-count", profileId, day],
    enabled: !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      const { count, error } = await supabase.from("player_scheduled_activities")
        .select("id", { count: "exact", head: true }).eq("profile_id", profileId!)
        .in("status", ["scheduled", "in_progress"])
        .lt("scheduled_start", end.toISOString()).gt("scheduled_end", start.toISOString());
      if (error) throw error;
      return count;
    },
  });
  const achievements = useQuery({
    queryKey: ["player-achievements", profileId, "section-count"],
    enabled: !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase.from("player_achievements")
        .select("id", { count: "exact", head: true }).eq("profile_id", profileId!).not("unlocked_at", "is", null);
      if (error) throw error;
      return count;
    },
  });
  const lifestyle = useQuery({
    queryKey: ["behavior-settings", profileId, "section-summary"],
    enabled: !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("player_behavior_settings")
        .select("travel_comfort, partying_intensity").eq("profile_id", profileId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  return { schedule, achievements, lifestyle };
}