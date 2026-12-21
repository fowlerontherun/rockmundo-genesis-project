import { describe, expect, it } from "vitest";
import { manufacturingWindow, summarizeRecordingSessions, releaseTrackQuality, matchesReleaseSearch } from "./productionPresentation";

describe("production presentation", () => {
  it("only displays aggregate track quality when every rating is available", () => {
    expect(releaseTrackQuality([{song:{quality_score:0}}, {song:{quality_score:100}}])).toBe(50);
    expect(releaseTrackQuality([{song:{quality_score:0}}])).toBe(0);
    expect(releaseTrackQuality([{song:{quality_score:95}}, {song:null}])).toBeNull();
    expect(releaseTrackQuality([{song:{quality_score:NaN}}])).toBeNull();
    expect(releaseTrackQuality([])).toBeNull();
  });
  it("finds releases by title, artist or actual loaded track titles", () => {
    const release = {title:"Live Sessions", artist_name:"The Band", release_songs:[{song:{title:"After Dark"}}, {song:null}]};
    expect(matchesReleaseSearch(release, " after DARK ")).toBe(true);
    expect(matchesReleaseSearch(release, "the band")).toBe(true);
    expect(matchesReleaseSearch(release, "sessions")).toBe(true);
    expect(matchesReleaseSearch(release, "unknown")).toBe(false);
    expect(matchesReleaseSearch(release, "   ")).toBe(true);
  });
  it("distinguishes missing session data from verified empty records", () => {
    expect(summarizeRecordingSessions(null).map(metric => metric.value)).toEqual([null, null, null]);
    expect(summarizeRecordingSessions([]).map(metric => metric.value)).toEqual([0, 0, 0]);
  });
  it("counts authoritative states without inferring completion from time", () => {
    expect(summarizeRecordingSessions([{status:"in_progress"}, {status:"scheduled"}, {status:"completed"}, {status:"cancelled"}, {status:"failed"}]).map(metric => metric.value)).toEqual([1, 1, 1]);
  });
  it("shows elapsed manufacturing time without asserting a release is ready", () => {
    const start = "2026-12-20T12:00:00Z", end = "2026-12-20T14:00:00Z";
    expect(manufacturingWindow(start, end, Date.parse("2026-12-20T13:00:00Z")).percent).toBe(50);
    expect(manufacturingWindow(start, end, Date.parse(end))).toEqual({percent:100, label:"Awaiting manufacturing status update"});
    expect(manufacturingWindow(end, start, Date.parse(end)).percent).toBeNull();
    expect(manufacturingWindow(null, end, Date.parse(end)).percent).toBeNull();
  });
});
