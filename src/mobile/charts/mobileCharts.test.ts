import { describe, expect, it } from "vitest";
import { chartTrendText, chartWeeksText, groupChartPlacements, songChartRankings, type CompanionChartRow } from "./mobileCharts";

const row = (id: string, song_id: string, chart_type: string, rank: number, extra: Partial<CompanionChartRow> = {}): CompanionChartRow =>
  ({ id, song_id, chart_type, rank, trend: "stable", trend_change: 0, weeks_on_chart: 1, ...extra });
const titles = { s1: "Neon Tide", s2: "Ash Road" };

describe("companion chart placements", () => {
  it("groups the band's own songs by chart with the best position first", () => {
    const summary = groupChartPlacements([
      row("1", "s1", "streaming", 12), row("2", "s2", "combined", 4), row("3", "s1", "combined", 2), row("4", "s2", "radio_airplay", 30),
    ], titles);
    expect(summary.groups.map((group) => group.type)).toEqual(["combined", "streaming", "radio_airplay"]);
    expect(summary.groups[0].placements.map((p) => [p.title, p.rank])).toEqual([["Neon Tide", 2], ["Ash Road", 4]]);
    expect(summary.chartingSongs).toBe(2);
    expect(summary.bestRank).toBe(2);
  });

  it("drops other artists' songs, unsupported charts and invalid positions", () => {
    const summary = groupChartPlacements([
      row("1", "other", "combined", 1), row("2", "s1", "cassette_sales", 1), row("3", "s1", "combined", 0), row("4", "s1", "combined", 7), row("5", "s1", "combined", 9),
    ], titles);
    expect(summary.groups).toHaveLength(1);
    expect(summary.groups[0].placements).toEqual([{ songId: "s1", title: "Neon Tide", rank: 7, trend: "stable", trendChange: 0, weeks: 1 }]);
    expect(groupChartPlacements([], titles)).toEqual({ groups: [], chartingSongs: 0, bestRank: null });
  });

  it("describes movement and weeks on chart", () => {
    expect(chartTrendText("up", 3)).toBe("Up 3");
    expect(chartTrendText("down", -2)).toBe("Down 2");
    expect(chartTrendText("new", null)).toBe("New entry");
    expect(chartTrendText("stable", 0)).toBe("No change");
    expect(chartWeeksText(1)).toBe("1 week on chart");
    expect(chartWeeksText(8)).toBe("8 weeks on chart");
    expect(chartWeeksText(null)).toBeNull();
  });
});

it("shows each song's rankings, including songs not charting, without inventing ranks", () => {
  const rankings = songChartRankings([row("1", "s1", "combined", 8), row("2", "s1", "streaming", 2), row("3", "other", "combined", 1)], { ...titles, s3: "Winter Moon" });
  expect(rankings.map(song => song.songId)).toEqual(["s1", "s2", "s3"]);
  expect(rankings[0].charts.map(chart => chart.placement?.rank ?? null)).toEqual([8, 2, null, null]);
  expect(rankings[1].bestRank).toBeNull();
  expect(rankings[1].charts.every(chart => chart.placement === null)).toBe(true);
});
