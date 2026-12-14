import { describe, it, expect } from "vitest";
import { partitionFMModules, mostSpecificNavigationPath, FM_MODULES } from "./fmNavigation";

describe("simplified navigation", () => {
  it.each([true, false])("preserves all permitted modules (admin=%s)", (admin) => {
    const { primary, overflow } = partitionFMModules(admin);
    expect([...primary, ...overflow].map((m) => m.id).sort()).toEqual(FM_MODULES.filter((m) => (m.primary ?? true) && (admin || m.id !== "admin")).map((m) => m.id).sort());
    expect(primary.map((m) => m.id)).toContain("schedule");
    expect(overflow.map((m) => m.id)).toContain("business");
    expect(overflow.some((m) => m.id === "admin")).toBe(admin);
  });
  it("selects the most specific tab and respects path boundaries", () => {
    expect(mostSpecificNavigationPath("/music/recording/session?x=1", ["/music", "/music/recording"])).toBe("/music/recording");
    expect(mostSpecificNavigationPath("/musical", ["/music"])).toBeUndefined();
  });
});
