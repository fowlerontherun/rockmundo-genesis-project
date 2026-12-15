import { describe, expect, it } from "vitest";
import { entranceCues } from "./entranceCues";
const performers = [
  { id: "guitar", visible: true, lifecycleState: "entering" },
  { id: "drums", visible: true, lifecycleState: "taking_position" },
  { id: "vocals", visible: false, lifecycleState: "entering" },
];
describe("entrance cues", () => {
  it("features visible entering performers in entrance order", () => {
    expect(entranceCues(3000, 10000, performers, ["vocals", "drums", "guitar"], false)?.performerId).toBe("drums");
  });
  it("moves on once the earlier performer is ready", () => {
    expect(entranceCues(5000, 10000, performers.map(p => p.id === "drums" ? { ...p, lifecycleState: "performing" } : p), ["drums", "guitar"], false)?.performerId).toBe("guitar");
  });
  it("stops at the first song and respects reduced motion", () => {
    expect(entranceCues(10000, 10000, performers, ["drums"], false)).toBeNull();
    expect(entranceCues(3000, 10000, performers, ["drums"], true)).toBeNull();
    expect(entranceCues(3000, undefined, performers, ["drums"], false)).toBeNull();
  });
  it("does not focus hidden or already positioned musicians", () => {
    expect(entranceCues(3000, 10000, performers, ["vocals"], false)).toBeNull();
  });
});