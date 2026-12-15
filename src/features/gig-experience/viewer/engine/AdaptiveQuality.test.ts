import { describe, expect, it } from "vitest";
import { sampleAdaptiveQuality, type AdaptiveQualityState } from "./AdaptiveQuality";

describe("adaptive gig quality", () => {
  it("requires five consecutive slow samples before stepping down", () => {
    let state: AdaptiveQualityState = { tier: "high", slowSamples: 0 };
    for (let i = 0; i < 4; i++) state = sampleAdaptiveQuality(state, 20, true);
    expect(state.tier).toBe("high");
    state = sampleAdaptiveQuality(state, 20, true);
    expect(state).toEqual({ tier: "standard", slowSamples: 0 });
    for (let i = 0; i < 5; i++) state = sampleAdaptiveQuality(state, 18, true);
    expect(state).toEqual({ tier: "low", slowSamples: 0 });
  });
  it("ignores inactive, invalid and healthy samples", () => {
    for (const fps of [0, NaN, Infinity, 24, 60]) {
      expect(sampleAdaptiveQuality({ tier: "high", slowSamples: 4 }, fps, true)).toEqual({ tier: "high", slowSamples: 0 });
    }
    expect(sampleAdaptiveQuality({ tier: "standard", slowSamples: 4 }, 12, false)).toEqual({ tier: "standard", slowSamples: 0 });
  });
  it("never increases quality or goes below low", () => {
    expect(sampleAdaptiveQuality({ tier: "low", slowSamples: 4 }, 10, true)).toEqual({ tier: "low", slowSamples: 0 });
    expect(sampleAdaptiveQuality({ tier: "low", slowSamples: 0 }, 60, true).tier).toBe("low");
  });
});
