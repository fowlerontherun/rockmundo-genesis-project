import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { MAX_STREAM_ROWS, recentBandCharts, summarizeBandStreams, type BandStreamRow, type BandChartRow } from "./streamingPerformance";

/** The caller supplies only verified current band memberships for the active character. */
export function useMobileStreamingPerformance(profileId: string, bandIds: string[]) {
  const ids = [...new Set(bandIds)].sort();
  const enabled = Boolean(profileId && ids.length);
  const streams = useQuery({
    queryKey: ["mobile-streaming-performance", profileId, ids],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error, count } = await supabase.from("song_releases")
        .select("id,song_id,band_id,total_streams,song:songs!song_releases_song_id_fkey(title)", { count: "exact" })
        .in("band_id", ids).order("id").limit(MAX_STREAM_ROWS);
      if (error) throw error;
      if (!data) throw new Error("Streaming records unavailable.");
      return summarizeBandStreams(data as unknown as BandStreamRow[], count, ids);
    },
  });
  const charts = useQuery({
    queryKey: ["mobile-chart-performance", profileId, ids],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("chart_entries")
        .select("id,rank,chart_type,chart_date,country,song:songs!chart_entries_song_id_fkey!inner(title,band_id)")
        .in("song.band_id", ids).gt("rank", 0)
        .order("chart_date", { ascending: false }).order("rank").order("id").limit(6);
      if (error) throw error;
      return recentBandCharts((data ?? []) as unknown as BandChartRow[], ids);
    },
  });
  return { streams, charts };
}
