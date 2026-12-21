import { describe, expect, it } from "vitest";
import { activeBandSection, bandSectionLocation, bandSections } from "./bandSections";

describe("band workspace deep links", () => {
  it.each(bandSections)("round trips %s without losing band context", section => {
    const target = bandSectionLocation(section, { search: "?bandId=abc&tab=chat", hash: "#details" });
    const params = new URLSearchParams(target.search);
    expect(params.get("bandId")).toBe("abc");
    expect(target.hash).toBe("#details");
    expect(activeBandSection(target.pathname, params)).toBe(section);
    if (section === "chat" || section === "earnings") {
      expect(target.pathname).toBe("/band");
      expect(params.get("tab")).toBe(section);
    } else expect(params.has("tab")).toBe(false);
  });
  it("prioritises explicit routes and ignores unknown tabs", () => {
    expect(activeBandSection("/band/members", new URLSearchParams("tab=chat"))).toBe("members");
    expect(activeBandSection("/band", new URLSearchParams("tab=other"))).toBe("overview");
  });
});
