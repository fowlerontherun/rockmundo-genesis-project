import { describe, expect, it } from "vitest";
import type { TotpBroadcastReplay } from "./api";
import {
  buildTotpContinuityCopy,
  buildTotpProgrammeRundown,
  orderTotpProgrammeReplays,
} from "./programmeContinuity";

function replay(id: string, runningOrder: number, chartRank: number, bandName: string, songTitle: string, stage: TotpBroadcastReplay["payload"]["stage"] = "main_stage"): TotpBroadcastReplay {
  return {
    id,
    performance_id: `performance-${id}`,
    replay_version: 4,
    stage_key: stage,
    presenter_key: "alex_rayne",
    duration_ms: 120_000,
    checksum: `checksum-${id}`,
    generated_at: "2026-09-17T20:00:00Z",
    payload: {
      schemaVersion: 4,
      episodeId: "episode-1",
      episodeNumber: 1,
      episodeDate: "2026-09-17",
      broadcastAt: "2026-09-17T20:00:00Z",
      performanceId: `performance-${id}`,
      runningOrder,
      presenterKey: "alex_rayne",
      showVariant: "regular",
      band: { id: `band-${id}`, name: bandName, members: [] },
      song: { id: `song-${id}`, title: songTitle, genre: "rock", qualifyingRank: chartRank },
      stage,
      performanceDurationMs: 110_000,
      totalDurationMs: 120_000,
      cues: [],
    },
  };
}

const fixtures = [
  replay("c", 3, 1, "The Number Ones", "Top Spot"),
  replay("a", 1, 18, "Opening Act", "First Song"),
  replay("b", 2, 7, "Second Act", "Next Song", "rock_stage"),
];

describe("Top of the Pops programme continuity", () => {
  it("keeps programme playback in locked running order", () => {
    expect(orderTotpProgrammeReplays(fixtures).map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("builds a chart-ranked rundown without pretending it is the full Top 40", () => {
    const rundown = buildTotpProgrammeRundown(fixtures);
    expect(rundown.map((item) => [item.chartRank, item.bandName])).toEqual([
      [1, "The Number Ones"],
      [7, "Second Act"],
      [18, "Opening Act"],
    ]);
  });

  it("opens with the first locked running-order act", () => {
    const copy = buildTotpContinuityCopy("opening", fixtures);
    expect(`${copy.headline} ${copy.body}`).toContain("Opening Act");
    expect(copy.presentation).toBeTruthy();
    expect(copy.nextAct?.bandName).toBe("Opening Act");
    expect(copy.nextAct?.chartRank).toBe(18);
  });

  it("links the completed act to the next act using frozen chart ranks", () => {
    const copy = buildTotpContinuityCopy("between", fixtures, 0);
    const spoken = `${copy.headline} ${copy.body}`;
    expect(spoken).toContain("Opening Act");
    expect(spoken).toContain("Second Act");
    expect(spoken).toMatch(/18|number 18/);
    expect(spoken).toMatch(/7|number 7/);
    expect(spoken).toContain("rock stage");
    expect(copy.nextAct?.stage).toBe("rock_stage");
  });

  it("keeps every deterministic between-act variant tied to the frozen ranks and stage", () => {
    const variants = new Set<string>();
    for (let index = 0; index < 100; index++) {
      const acts = [
        // Vary one ID independently: varying both together only visits
        // three hash buckets, so it cannot prove all six variants.
        replay("previous-fixed", 1, 18, "Opening Act", "Unspoken First"),
        replay("next-" + index, 2, 7, "Second Act", "Unspoken Next", "rock_stage"),
      ];
      const copy = buildTotpContinuityCopy("between", acts, 0);
      const spoken = copy.headline + " " + copy.body;
      variants.add(copy.eyebrow);
      expect(spoken).toContain("Opening Act");
      expect(spoken).toContain("Second Act");
      expect(spoken).toContain("number 18");
      expect(spoken).toContain("number 7");
      expect(spoken).toContain("rock stage");
      expect(spoken).not.toContain("Unspoken");
      expect(buildTotpContinuityCopy("between", [...acts].reverse(), 0)).toEqual(copy);
    }
    expect(variants.size).toBe(6);
  });

  it("calls out a performed number one in the closing sequence", () => {
    const copy = buildTotpContinuityCopy("closing", fixtures, 2);
    expect(`${copy.headline} ${copy.body}`).toContain("The Number Ones");
    expect(`${copy.headline} ${copy.body}`).toMatch(/#1|number one/);
  });

  it("does not invent a number one when the episode has no #1 performance", () => {
    const withoutNumberOne = fixtures.filter((item) => item.payload.song.qualifyingRank !== 1);
    const copy = buildTotpContinuityCopy("closing", withoutNumberOne, 1);
    expect(`${copy.headline} ${copy.body}`.toLowerCase()).toMatch(/goodnight|next show|next time/);
  });
});
