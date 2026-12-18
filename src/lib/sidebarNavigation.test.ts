import { describe, expect, it } from "vitest";
import { compactSidebarGroups, sidebarDestinationKey } from "./sidebarNavigation";

const item = (path: string) => ({ path, active: false });
const groups = [
  { label: "Overview", items: [item("/music"), item("/home"), item("/schedule"), item("/inbox"), item("/version-history")] },
  { label: "Create", items: [item("/recording-studio"), item("/song-manager"), item("/music/recording"), item("/music/songs"), item("/stage-practice"), item("/music/practice")] },
  { label: "Release", items: [item("/release-manager"), item("/music/releases"), item("/release-manager")] },
];
describe("compact sidebar groups", () => {
  it("keeps the global destinations in their global navigation only", () => {
    const result = compactSidebarGroups(groups, "/music", "/music");
    expect(result.map(group => group.label)).toEqual(["Create", "Release"]);
    expect(result.flatMap(group => group.items.map(i => i.path))).toEqual([
      "/recording-studio", "/song-manager", "/stage-practice", "/release-manager",
    ]);
  });
  it("matches either canonical or legacy routes without double selection", () => {
    for (const path of ["/music/recording", "/recording-studio", "/recording-studio/session"]) {
      const selected = compactSidebarGroups(groups, "/music", path).flatMap(g => g.items).filter(i => i.active);
      expect(selected.map(i => i.path)).toEqual(["/recording-studio"]);
    }
  });
  it("does not merge distinct workflows or query-qualified destinations", () => {
    expect(sidebarDestinationKey("/music/recording?mode=band")).toBe("/music/recording?mode=band");
    const result = compactSidebarGroups([{ label: "Perform", items: [item("/band/gigs"), item("/gigs/advanced/support"), item("/gig-booking")] }], "/band", "/gigs/advanced/support");
    expect(result[0].items).toHaveLength(3);
    expect(result[0].items.filter(i => i.active).map(i => i.path)).toEqual(["/gigs/advanced/support"]);
  });
  it("preserves group order and never mutates the source configuration", () => {
    compactSidebarGroups(groups, "/music", "/recording-studio");
    expect(groups[0].items).toHaveLength(5);
    expect(groups[1].items.every(i => !i.active)).toBe(true);
  });
  it("selects the most specific nested destination", () => {
    const result = compactSidebarGroups([{ label: "Social", items: [item("/twaater"), item("/twaater/messages")] }], "/social", "/twaater/messages/123");
    expect(result[0].items.filter(i => i.active).map(i => i.path)).toEqual(["/twaater/messages"]);
  });
});
