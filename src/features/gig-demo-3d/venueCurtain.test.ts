import { describe, expect, it } from "vitest";
import * as T from "three";
import { buildFrontCurtain, curtainOpening } from "./venueCurtain";
import { resolveVenueProfile } from "./venueProfile";

describe("theatre curtain", () => {
  it("opens before entry and closes after departure", () => {
    expect(curtainOpening(0, 5000, 20000, false)).toBe(0);
    expect(curtainOpening(3750, 5000, 20000, false)).toBe(.5);
    expect(curtainOpening(5000, 5000, 20000, false)).toBe(1);
    expect(curtainOpening(21500, 5000, 20000, false)).toBe(.5);
    expect(curtainOpening(23000, 5000, 20000, false)).toBe(0);
  });
  it("supports direct transitions and missing entry cues", () => {
    expect(curtainOpening(4999, 5000, 20000, true)).toBe(0);
    expect(curtainOpening(5000, 5000, 20000, true)).toBe(1);
    expect(curtainOpening(20000, 5000, 20000, true)).toBe(0);
    expect(curtainOpening(0, undefined, undefined, false)).toBe(1);
  });
  it("creates curtains only in theatres", () => {
    const scene = new T.Scene();
    expect(buildFrontCurtain(scene, resolveVenueProfile({ type: "festival_stage" }))).toBeNull();
    expect(buildFrontCurtain(scene, resolveVenueProfile({ type: "rock_club" }))).toBeNull();
    const update = buildFrontCurtain(scene, resolveVenueProfile({ type: "theatre" }));
    expect(update).not.toBeNull();
    update?.(1);
    expect(scene.getObjectByName("animated-front-curtain")?.children.every(child => !child.visible)).toBe(true);
    update?.(0);
    expect(scene.getObjectByName("animated-front-curtain")?.children.every(child => child.visible)).toBe(true);
  });
});