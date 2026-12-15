import { describe, expect, it } from "vitest";
import { houseLighting } from "./houseLighting";
describe("house lighting", () => {
  it("dims before the first song", () => {
    expect(houseLighting(0, 10000, 50000, false)).toBe(1);
    expect(houseLighting(7000, 10000, 50000, false)).toBe(.5);
    expect(houseLighting(10000, 10000, 50000, false)).toBe(0);
  });
  it("restores the lights after the final exit", () => {
    expect(houseLighting(49999, 10000, 50000, false)).toBe(0);
    expect(houseLighting(53000, 10000, 50000, false)).toBe(.5);
    expect(houseLighting(56000, 10000, 50000, false)).toBe(1);
  });
  it("uses direct transitions in reduced motion and ignores missing cues", () => {
    expect(houseLighting(7000, 10000, 50000, true)).toBe(1);
    expect(houseLighting(10000, 10000, 50000, true)).toBe(0);
    expect(houseLighting(50000, 10000, 50000, true)).toBe(1);
    expect(houseLighting(10000, undefined, undefined, false)).toBeUndefined();
  });
});