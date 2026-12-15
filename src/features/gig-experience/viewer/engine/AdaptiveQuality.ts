import type { PerformanceTier } from "./ViewerDiagnostics";

export interface AdaptiveQualityState { tier: PerformanceTier; slowSamples: number }
export function sampleAdaptiveQuality(state: AdaptiveQualityState, fps: number, active: boolean): AdaptiveQualityState {
  if (!active || !Number.isFinite(fps) || fps <= 0 || fps >= 24) return { ...state, slowSamples: 0 };
  if (state.tier === "low") return { tier: "low", slowSamples: 0 };
  const slowSamples = state.slowSamples + 1;
  if (slowSamples < 5) return { ...state, slowSamples };
  return { tier: state.tier === "high" ? "standard" : "low", slowSamples: 0 };
}
