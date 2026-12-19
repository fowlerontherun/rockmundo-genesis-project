import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { COMPANION_CHART_TYPES, type CompanionChartRow } from "./mobileCharts";

const SONG_LIMIT = 300;
const CHUNK = 100;

export interface MobileChartPositions { chartDate: string | null; rows: CompanionChartRow[]; titles: Record<string, string>; songCount: number }

/** Latest published chart rows for one band's songs in one scope ("all" = worldwide). Read-only. */
export function useMobileChartPositions(bandId: string | null, scope: string) {
  return useQuery({
    queryKey: ["mobile-chart-positions", bandId, scope],
    enabled: Boolean(bandId),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MobileChartPositions> => {
      const { data: songs, error: songError } = await supabase.from("songs").select("id,title")
        .eq("band_id", bandId!).order("created_at", { ascending: false }).limit(SONG_LIMIT);
      if (songError) throw songError;
      const titles: Record<string, string> = {};
      for (const song of songs ?? []) titles[song.id] = song.title;
      const ids = Object.keys(titles);
      if (!ids.length) return { chartDate: null, rows: [], titles, songCount: 0 };

      const { data: latest, error: latestError } = await supabase.from("chart_entries").select("chart_date")
        .eq("country", scope).in("chart_type", [...COMPANION_CHART_TYPES])
        .order("chart_date", { ascending: false }).limit(1).maybeSingle();
      if (latestError) throw latestError;
      const chartDate = latest?.chart_date ?? null;
      if (!chartDate) return { chartDate: null, rows: [], titles, songCount: ids.length };

      const chunks: string[][] = [];
      for (let index = 0; index < ids.length; index += CHUNK) chunks.push(ids.slice(index, index + CHUNK));
      const results = await Promise.all(chunks.map((chunk) => supabase.from("chart_entries")
        .select("id,song_id,chart_type,rank,trend,trend_change,weeks_on_chart")
        .eq("chart_date", chartDate).eq("country", scope)
        .in("chart_type", [...COMPANION_CHART_TYPES]).in("song_id", chunk)
        .order("rank", { ascending: true }).limit(1000)));
      const rows: CompanionChartRow[] = [];
      for (const result of results) {
        if (result.error) throw result.error;
        rows.push(...((result.data ?? []) as CompanionChartRow[]));
      }
      return { chartDate, rows, titles, songCount: ids.length };
    },
  });
}
