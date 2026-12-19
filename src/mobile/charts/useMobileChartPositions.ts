import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { COMPANION_CHART_TYPES, type CompanionChartRow } from "./mobileCharts";

const PAGE_SIZE = 500;
const CHUNK = 100;

export interface MobileChartPositions { chartDate: string | null; chartDates?: Record<string, string | null>; rows: CompanionChartRow[]; titles: Record<string, string>; songCount: number }

/** Latest published chart rows for one band's songs in one scope ("all" = worldwide). Read-only. */
export function useMobileChartPositions(bandId: string | null, scope: string) {
  return useQuery({
    queryKey: ["mobile-chart-positions", bandId, scope],
    enabled: Boolean(bandId),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MobileChartPositions> => {
      const titles: Record<string, string> = {};
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data: songs, error: songError } = await supabase.from("songs").select("id,title")
          .eq("band_id", bandId!).order("id").range(offset, offset + PAGE_SIZE - 1);
        if (songError) throw songError;
        for (const song of songs ?? []) titles[song.id] = song.title;
        if ((songs?.length ?? 0) < PAGE_SIZE) break;
      }
      const ids = Object.keys(titles);
      if (!ids.length) return { chartDate: null, rows: [], titles, songCount: 0 };

      // Formats can publish at different times: never hide a slower chart's latest results.
      const latestResults = await Promise.all(COMPANION_CHART_TYPES.map(async (type) => {
        const { data, error } = await supabase.from("chart_entries").select("chart_date")
          .eq("country", scope).eq("chart_type", type)
          .order("chart_date", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        return [type, data?.chart_date ?? null] as const;
      }));
      const chartDates = Object.fromEntries(latestResults);
      const chartDate = latestResults.map(([, date]) => date).filter(Boolean).sort().at(-1) ?? null;
      const results = await Promise.all(latestResults.flatMap(([type, date]) => {
        if (!date) return [];
        const queries = [];
        for (let index = 0; index < ids.length; index += CHUNK) {
          queries.push(supabase.from("chart_entries")
            .select("id,song_id,chart_type,rank,trend,trend_change,weeks_on_chart")
            .eq("chart_date", date).eq("country", scope).eq("chart_type", type)
            .in("song_id", ids.slice(index, index + CHUNK)).order("rank", { ascending: true }).range(0, 999));
        }
        return queries;
      }));
      const rows: CompanionChartRow[] = [];
      for (const result of results) {
        if (result.error) throw result.error;
        rows.push(...((result.data ?? []) as CompanionChartRow[]));
      }
      return { chartDate, chartDates, rows, titles, songCount: ids.length };
    },
  });
}
