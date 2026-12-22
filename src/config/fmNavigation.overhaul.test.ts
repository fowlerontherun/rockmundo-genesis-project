import { describe, expect, it } from "vitest";
import { findModuleForPath, FM_MODULES } from "./fmNavigation";

const v2 = import.meta.env.VITE_UI_V2_ENABLED === "true";

describe("player navigation overhaul", () => {
  it.each(["/skills", "/character/skills", "/education", "/education?tab=courses", "/progression"])("keeps learning in Character: %s", (path) => {
    expect(findModuleForPath(path).id).toBe("character");
  });
  it("exposes learning in Character and retains the Career education shortcut", () => {
    const character = FM_MODULES.find((module) => module.id === "character")!;
    const career = FM_MODULES.find((module) => module.id === "career")!;
    expect(character.sidebar.flatMap((group) => group.items).map((item) => item.path)).toEqual(expect.arrayContaining(["/skills", "/education", "/progression"]));
    expect(career.sidebar.flatMap((group) => group.items).some((item) => item.path === "/education")).toBe(true);
  });
  it.each([["/schedule/week", v2 ? "overview" : "schedule"], ["/music/recording", "music"], ["/band/gigs", "band-live"], ["/business/finances", "business"], ["/admin/players", "admin"]])("preserves module ownership for %s", (path, expected) => {
    expect(findModuleForPath(path).id).toBe(expected);
  });
});
