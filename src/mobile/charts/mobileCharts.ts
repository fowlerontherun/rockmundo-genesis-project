/** Read-only helpers for the companion chart-positions screen. */
export const COMPANION_CHART_TYPES = ["combined", "streaming", "record_sales", "radio_airplay"] as const;
export type CompanionChartType = (typeof COMPANION_CHART_TYPES)[number];
export const COMPANION_CHART_LABELS: Record<CompanionChartType, string> = {
  combined: "Overall chart",
  streaming: "Streaming",
  record_sales: "Record sales",
  radio_airplay: "Radio airplay",
};
/** chart_entries stores the worldwide chart under this country value. */
export const WORLDWIDE_CHART_SCOPE = "all";

export interface CompanionChartRow {
  id: string;
  song_id: string;
  chart_type: string;
  rank: number;
  trend: string | null;
  trend_change: number | null;
  weeks_on_chart: number | null;
}
export interface CompanionChartPlacement { songId: string; title: string; rank: number; trend: string | null; trendChange: number | null; weeks: number | null }
export interface CompanionChartGroup { type: CompanionChartType; label: string; placements: CompanionChartPlacement[] }
export interface CompanionChartSummary { groups: CompanionChartGroup[]; chartingSongs: number; bestRank: number | null }

/** Every catalogue song, including those absent from the selected published charts. */
export function songChartRankings(rows: CompanionChartRow[], titles: Record<string, string>) {
  const summary = groupChartPlacements(rows, titles);
  return Object.entries(titles).map(([songId, title]) => {
    const charts = COMPANION_CHART_TYPES.map((type) => ({
      type, label: COMPANION_CHART_LABELS[type],
      placement: summary.groups.find((group) => group.type === type)?.placements.find((placement) => placement.songId === songId) ?? null,
    }));
    const ranks = charts.flatMap((chart) => chart.placement ? [chart.placement.rank] : []);
    return { songId, title, charts, bestRank: ranks.length ? Math.min(...ranks) : null };
  }).sort((a, b) => (a.bestRank ?? Infinity) - (b.bestRank ?? Infinity) || a.title.localeCompare(b.title));
}

/** Groups a band's own chart rows by chart, best position first. Rows for songs outside `titles` are dropped. */
export function groupChartPlacements(rows: CompanionChartRow[], titles: Record<string, string>): CompanionChartSummary {
  const best = new Map<string, CompanionChartRow>();
  for (const row of rows) {
    if (!(COMPANION_CHART_TYPES as readonly string[]).includes(row.chart_type)) continue;
    if (!Object.prototype.hasOwnProperty.call(titles, row.song_id)) continue;
    if (!Number.isInteger(row.rank) || row.rank < 1) continue;
    const key = `${row.chart_type}:${row.song_id}`;
    const current = best.get(key);
    if (!current || row.rank < current.rank) best.set(key, row);
  }
  const kept = [...best.values()];
  const groups = COMPANION_CHART_TYPES.map((type) => ({
    type, label: COMPANION_CHART_LABELS[type],
    placements: kept.filter((row) => row.chart_type === type)
      .sort((a, b) => a.rank - b.rank || titles[a.song_id].localeCompare(titles[b.song_id]))
      .map((row) => ({ songId: row.song_id, title: titles[row.song_id], rank: row.rank, trend: row.trend, trendChange: row.trend_change, weeks: row.weeks_on_chart })),
  })).filter((group) => group.placements.length > 0);
  return {
    groups,
    chartingSongs: new Set(kept.map((row) => row.song_id)).size,
    bestRank: kept.length ? Math.min(...kept.map((row) => row.rank)) : null,
  };
}

export function chartTrendText(trend: string | null, change: number | null): string {
  const places = typeof change === "number" && Number.isFinite(change) ? Math.abs(Math.round(change)) : 0;
  if (trend === "new") return "New entry";
  if (trend === "up") return places ? `Up ${places}` : "Up";
  if (trend === "down") return places ? `Down ${places}` : "Down";
  return "No change";
}

export function chartWeeksText(weeks: number | null): string | null {
  if (typeof weeks !== "number" || !Number.isFinite(weeks) || weeks < 1) return null;
  return weeks === 1 ? "1 week on chart" : `${Math.round(weeks)} weeks on chart`;
}
