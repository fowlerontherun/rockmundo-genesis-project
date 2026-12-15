import { describe, expect, it } from "vitest";
import { finaleBowPitch, stageTravelYaw } from "./finalePose";
describe("finale pose", () => {
  it("starts and ends upright with a bounded bow", () => {
    expect(finaleBowPitch(0, false, false)).toBe(0);
    expect(finaleBowPitch(.575, false, false)).toBeCloseTo(.28);
    expect(finaleBowPitch(1, false, false)).toBeCloseTo(0);
  });
  it("respects reduced motion and stationary instruments", () => {
    expect(finaleBowPitch(.575, true, false)).toBe(0);
    expect(finaleBowPitch(.575, false, true)).toBe(0);
  });
  it("faces backstage while retaining television limits", () => {
    expect(stageTravelYaw(0, -1, false, 0)).toBeCloseTo(Math.PI);
    expect(stageTravelYaw(0, -1, true, 0)).toBeCloseTo(.72);
    expect(stageTravelYaw(0, 0, false, 1)).toBe(1);
  });
});