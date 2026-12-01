export interface BandStreamRow {
  id: string;
  song_id: string;
  band_id: string;
  total_streams: number | null;
  song: { title: string | null } | null;
}

export interface BandChartRow {
  id: string;
  rank: number | null;
  chart_type: string;
  chart_date: string;
  country: string | null;
  song: { title: string | null; band_id: string | null } | null;
}

export const MAX_STREAM_ROWS = 1000;

/** Sum distinct distribution records, not song counters plus distribution totals. */
export function summarizeBandStreams(rows: BandStreamRow[], count: number | null, bandIds: string[]) {
  if (count === null || count !== rows.length || count > MAX_STREAM_ROWS) {
    throw new Error("Streaming records are incomplete.");
  }
  const allowed = new Set(bandIds);
  const seen = new Set<string>();
  const tracks = new Map<string, { songId: string; title: string; streams: number }>();
  let totalStreams = 0;
  for (const row of rows) {
    if (!allowed.has(row.band_id) || seen.has(row.id)) throw new Error("Unexpected streaming record.");
    seen.add(row.id);
    if (typeof row.total_streams !== "number" || !Number.isSafeInteger(row.total_streams) || row.total_streams < 0) {
      throw new Error("Streaming count unavailable.");
    }
    const track = tracks.get(row.song_id) ?? { songId: row.song_id, title: row.song?.title || "Unknown track", streams: 0 };
    track.streams += row.total_streams;
    totalStreams += row.total_streams;
    tracks.set(row.song_id, track);
  }
  if (!Number.isSafeInteger(totalStreams)) throw new Error("Streaming total out of range.");
  return { totalStreams, trackCount: tracks.size, topTracks: [...tracks.values()]
    .sort((a, b) => b.streams - a.streams || a.songId.localeCompare(b.songId)).slice(0, 5) };
}

export function recentBandCharts(rows: BandChartRow[], bandIds: string[]) {
  const allowed = new Set(bandIds);
  return rows.filter((row) => row.song?.band_id && allowed.has(row.song.band_id)
    && typeof row.rank === "number" && Number.isInteger(row.rank) && row.rank > 0
    && Number.isFinite(Date.parse(row.chart_date)))
    .sort((a, b) => b.chart_date.localeCompare(a.chart_date) || a.rank! - b.rank! || a.id.localeCompare(b.id))
    .slice(0, 6);
}
