import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const bottom = readFileSync("src/mobile/shell/BottomNav.tsx", "utf8");
const top = readFileSync("src/mobile/shell/TopAppBar.tsx", "utf8");
const fab = readFileSync("src/mobile/shell/FabMenu.tsx", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
describe("stripped mobile navigation", () => {
  it("shows only schedule inbox chat and progression in primary nav", () => {
    for (const label of ["Schedule", "Inbox", "Chat", "XP / AP"]) expect(bottom).toContain(`label: "${label}"`);
    for (const removed of ["Career", "Social", "World", "Me"]) expect(bottom).not.toContain(`label: "${removed}"`);
  });
  it("removes unsupported top-bar and quick-action links", () => {
    expect(top).not.toContain("/mobile/world");
    expect(top).not.toContain("/mobile/me");
    expect(fab).not.toContain("Travel");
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
