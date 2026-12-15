import { describe, expect, it } from "vitest";
import type { GigViewerEvent } from "../../events/types";
import { finaleCues } from "./finaleCues";

const events = [
  { eventType: "finale_started", scheduledOffsetMs: 10000, durationMs: 4000, visualPayload: { type: "moment_effect" } },
  { scheduledOffsetMs: 14000, durationMs: 2000, visualPayload: { type: "band_exit" } },
] as unknown as GigViewerEvent[];

describe("finale cues", () => {
  it("does not invent a finale without a recorded cue", () => {
    expect(finaleCues([], 20000, false)).toBeNull();
    expect(finaleCues(events, 9999, false)).toBeNull();
  });
  it("acknowledges the audience until the recorded exit", () => {
    expect(finaleCues(events, 12000, false)).toMatchObject({ acknowledging: true, progress: .5, reaction: "applause", crowdRetention: 1 });
    expect(finaleCues(events, 14000, false)?.acknowledging).toBe(false);
  });
  it("gradually reduces stage lighting and crowd density", () => {
    expect(finaleCues(events, 17000, false)).toMatchObject({ reaction: "disperse" });
    expect(finaleCues(events, 20000, false)?.crowdRetention).toBeCloseTo(.35);
    expect(finaleCues(events, 20000, false)?.lightLevel).toBeCloseTo(.25);
    expect(finaleCues(events, 14000, true)?.lightLevel).toBe(.25);
  });
});
