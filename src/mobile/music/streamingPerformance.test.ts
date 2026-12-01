import { describe, expect, it } from "vitest";
import { recentBandCharts, summarizeBandStreams, type BandStreamRow, type BandChartRow } from "./streamingPerformance";

const stream = (id: string, songId: string, total: number | null, bandId = "band-a"): BandStreamRow => ({
  id, song_id: songId, band_id: bandId, total_streams: total, song: { title: songId },
});

describe("mobile streaming performance", () => {
  it("groups distribution records by song and ranks tracks by total streams", () => {
    expect(summarizeBandStreams([
      stream("1", "song-a", 10), stream("2", "song-a", 20), stream("3", "song-b", 25),
    ], 3, ["band-a"])).toEqual({
      totalStreams: 55, trackCount: 2,
      topTracks: [{ songId: "song-a", title: "song-a", streams: 30 }, { songId: "song-b", title: "song-b", streams: 25 }],
    });
  });
  it("distinguishes a verified empty result from incomplete, invalid or foreign records", () => {
    expect(summarizeBandStreams([], 0, ["band-a"])).toEqual({ totalStreams: 0, trackCount: 0, topTracks: [] });
    expect(() => summarizeBandStreams([], 1, ["band-a"])).toThrow();
    expect(() => summarizeBandStreams([], null, ["band-a"])).toThrow();
    expect(() => summarizeBandStreams([stream("1", "song-a", null)], 1, ["band-a"])).toThrow();
    expect(() => summarizeBandStreams([stream("1", "song-a", -1)], 1, ["band-a"])).toThrow();
    expect(() => summarizeBandStreams([stream("1", "song-a", 20, "band-b")], 1, ["band-a"])).toThrow();
    expect(() => summarizeBandStreams([stream("1", "song-a", 20), stream("1", "song-a", 20)], 2, ["band-a"])).toThrow();
  });
  it("keeps only valid chart positions for current bands, ordered by actual chart date", () => {
    const chart = (id: string, rank: number, date: string, band = "band-a"): BandChartRow => ({
      id, rank, chart_date: date, chart_type: "streaming", country: "UK", song: { title: id, band_id: band },
    });
    expect(recentBandCharts([
      chart("old", 1, "2026-10-13"), chart("new", 8, "2026-12-01"),
      chart("better", 2, "2026-12-01"), chart("foreign", 1, "2026-12-01", "band-b"),
      chart("invalid", 0, "2026-12-01"), chart("bad-date", 1, "invalid"),
    ], ["band-a"]).map((entry) => entry.id)).toEqual(["better", "new", "old"]);
  });
});
