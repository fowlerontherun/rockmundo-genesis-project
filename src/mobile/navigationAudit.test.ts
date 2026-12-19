import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { getCompanionNavSection, getMobileRouteMeta, resolveNotificationActionPath } from "./routeRegistry";
const bottom = readFileSync("src/mobile/shell/BottomNav.tsx", "utf8");
const top = readFileSync("src/mobile/shell/TopAppBar.tsx", "utf8");
const fab = readFileSync("src/mobile/shell/FabMenu.tsx", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
describe("stripped mobile navigation", () => {
  it("keeps the four primary companion destinations and More", () => {
    const items = [...bottom.matchAll(/\{ to: "([^"]+)", label: "([^"]+)"/g)].map(([, to, label]) => ({ to, label }));
    expect(items).toEqual([
      { to: "/mobile", label: "Today" },
      { to: "/mobile/music-progress", label: "Music" },
      { to: "/mobile/progression", label: "Career" },
      { to: "/mobile/chat", label: "Social" },
    ]);
    expect(bottom).toContain("<FabMenu");
  });
  it.each([
    ["/mobile", "schedule"],
    ["/mobile/music-progress", "music"],
    ["/mobile/band", "music"],
    ["/mobile/gig-day", "music"],
    ["/mobile/results", "music"],
    ["/mobile/progression", "career"],
    ["/mobile/education", "career"],
    ["/mobile/inbox", "social"],
    ["/mobile/chat", "social"],
    ["/mobile/social-checkin", "social"],
    ["/mobile/conversation/123", "social"],
    ["/mobile/festivals", "more"],
  ])("maps %s to the correct navigation section", (path, section) => {
    expect(getCompanionNavSection(path)).toBe(section);
  });
  it("registers every primary and More menu destination as a dedicated player route", () => {
    const primary = [...bottom.matchAll(/\{ to: "([^"]+)", label: "([^"]+)"/g)].map(([, to]) => to);
    const actions = [...fab.matchAll(/\bto: "(\/mobile[^"]*)"/g)].map(([, to]) => to);
    expect(primary).toHaveLength(4);
    expect(actions.length).toBeGreaterThan(10);
    for (const destination of [...primary, ...actions]) {
      const pathname = destination.split(/[?#]/)[0];
      const meta = getMobileRouteMeta(pathname);
      expect(meta, destination).toBeDefined();
      expect(meta?.auth, destination).toBe("player");
      expect(meta?.fallbackStatus, destination).toBe("dedicated");
      if (pathname !== "/mobile") {
        expect(app, destination).toContain(`path="${pathname.slice("/mobile/".length)}" element={`);
      }
    }
  });
  it.each([
    ["/mobile/share", "social"],
    ["/mobile/alerts", "schedule"],
    ["/mobile/feedback", "more"],
    ["/mobile/university/example", "career"],
    ["/mobile/festivals/example", "more"],
  ])("highlights the correct section for secondary route %s", (path, section) => {
    expect(getCompanionNavSection(path)).toBe(section);
  });
  it("preserves supported notification destinations and rejects unsupported mobile paths", () => {
    expect(resolveNotificationActionPath("/mobile/gig-day?gig=123")).toBe("/mobile/gig-day?gig=123");
    expect(resolveNotificationActionPath("/mobile/chat?room=friends")).toBe("/mobile/chat?room=friends");
    expect(resolveNotificationActionPath("/mobile/nonexistent")).toBeNull();
    expect(resolveNotificationActionPath("//example.com")).toBeNull();
  });
  it("links My Schedule directly to its rendered section", () => {
    expect(fab).toContain('to: "/mobile#mobile-week-schedule"');
    expect(readFileSync("src/mobile/pages/MobileHome.tsx", "utf8")).toContain('id="mobile-week-schedule"');
  });
  it("removes unsupported top-bar and quick-action links", () => {
    expect(top).not.toContain("/mobile/world");
    expect(top).not.toContain("/mobile/me");
    // Travel & City is now a dedicated read-only companion screen, so its link must point at a registered route.
    expect(fab).toContain('to: "/mobile/travel"');
    expect(getMobileRouteMeta("/mobile/travel")?.fallbackStatus).toBe("dedicated");
    expect(fab).not.toContain("Twaater");
    expect(fab).not.toContain("Recover");
  });
  it("only mounts supported dedicated mobile routes", () => {
    expect(app).toContain('path="inbox" element={<MobileSocial />}');
    expect(app).toContain('path="chat" element={<MobileSocial />}');
    expect(app).toContain('path="progression" element={<MobileProgression />}');
    expect(app).toContain('path="conversation/:friendProfileId" element={<MobileConversation />}');
    expect(app).toContain('path="results" element={<MobileResults />}');
    expect(app).toContain('path="band" element={<MobileBand />}');
    expect(app).toContain('path="gig-day" element={<MobileGigDay />}');
    expect(app).toContain('path="music-progress" element={<MobileMusicProgress />}');
    expect(app).toContain('path="social-checkin" element={<MobileSocialCheckin />}');
    expect(fab).toContain('to: "/mobile/social-checkin"');
    expect(fab).toContain('to: "/mobile/band"');
    expect(fab).toContain('to: "/mobile/gig-day"');
    expect(fab).toContain('to: "/mobile/music-progress"');
    expect(app).toContain('path="feedback" element={<MobileFeedback />}');
    expect(app).toContain('path="share" element={<MobileShare />}');
    expect(app).toContain('path="alerts" element={<MobileAlerts />}');
    expect(fab).not.toContain('to: "/social/share-studio"');
    expect(app).not.toContain('path="world" element={<MobileWorld');
    expect(app).not.toContain('path="me" element={<MobileMe');
  });
});
