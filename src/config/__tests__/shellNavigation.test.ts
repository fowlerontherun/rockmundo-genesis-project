import { afterEach, expect, it, vi } from "vitest";
import { contextualActions, findModuleForPath, partitionFMModules } from "../fmNavigation";
import { getNavigationDestinations } from "@/lib/navigationProductivity";
import { saveShellPage, shellPage } from "@/lib/shellHistory";
import { compactSidebarGroups } from "@/lib/sidebarNavigation";

vi.mock("../uiV2", () => ({ uiV2Class: "rm-ui-v2" }));

afterEach(() => sessionStorage.clear());

it.each([false, true])("keeps one player rail and admin-only search destinations (admin %s)", admin => {
  const { primary, overflow } = partitionFMModules(admin);
  expect(primary.map(m => m.label)).toEqual(["Dashboard", "My Life", "Band", "Music", "Career", "Business", "World", "Social", "Media"]);
  expect(overflow).toEqual([]);
  for (const module of primary) expect(findModuleForPath(module.rootPath)).toBe(module);
  const paths = getNavigationDestinations(admin ? "admin" : "user").map(d => d.path);
  expect(paths.some(path => path.startsWith("/admin"))).toBe(admin);
  expect(paths).toEqual(expect.arrayContaining(["/schedule", "/shop", "/inbox", "/media", "/business"]));
});

it.each([
  ["/schedule/week", "Dashboard", "/schedule/book"],
  ["/shop", "My Life", "/vip-subscribe"],
])("keeps contextual actions for %s", (path, label, action) => {
  const module = findModuleForPath(path);
  expect(module.label).toBe(label);
  expect(contextualActions(module, path)?.map(item => item.path)).toContain(action);
});

it("matches the destination after a band hub redirect without duplicating it", () => {
  const groups = [{ label: "Band", items: ["/band/rehearsals", "/rehearsals"].map(path => ({ path, active: false })) }];
  expect(compactSidebarGroups(groups, "/band", "/rehearsals")[0].items).toEqual([{ path: "/band/rehearsals", active: true }]);
});

it("isolates character history, preserves filters and anchors, and rejects unsafe restores", () => {
  const band = findModuleForPath("/band");
  const page = "/stage-equipment?tab=inventory#gear";
  saveShellPage("a", band, page);
  for (const href of ["/band", "//other.site/band", "/admin", "/music", "/band?token=private"]) {
    saveShellPage("a", band, href);
  }
  expect(shellPage("a", band)).toBe(page);
  expect(shellPage("b", band)).toBeNull();
  expect(shellPage(undefined, band)).toBeNull();
  const life = findModuleForPath("/character");
  saveShellPage("a", life, "/checkout-receipt?payment=private");
  expect(shellPage("a", life)).toBeNull();
});
