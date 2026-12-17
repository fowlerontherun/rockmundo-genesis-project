import { describe, expect, it } from "vitest";
import { normalizeHomeLayout } from "./PersonalisedOverview";

describe("normalizeHomeLayout", () => {
  const ids = ["wellness", "music", "band"];
  it("defaults to all panels in catalogue order", () => {
    expect(normalizeHomeLayout(null, ids)).toEqual(ids.map(id => ({ id, visible: true })));
  });
  it("preserves saved order and visibility and appends new panels", () => {
    expect(normalizeHomeLayout([{ id: "music", visible: false }, { id: "wellness", visible: true }], ids)).toEqual([
      { id: "music", visible: false }, { id: "wellness", visible: true }, { id: "band", visible: true },
    ]);
  });
  it("ignores invalid, removed and duplicate entries", () => {
    expect(normalizeHomeLayout([null, { id: "obsolete", visible: true }, { id: "music", visible: "false" }, { id: "band", visible: false }, { id: "band", visible: true }], ids)).toEqual([
      { id: "band", visible: false }, { id: "wellness", visible: true }, { id: "music", visible: true },
    ]);
  });
});
