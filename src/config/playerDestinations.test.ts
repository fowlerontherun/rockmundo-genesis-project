import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const router = readFileSync("src/App.tsx", "utf8");
const destinations = {
  "src/features/community-rewards/CommunityRewards.tsx": ["/music/charts", "/release-manager"],
  "src/components/news/LocalDailyBrief.tsx": ["/education?tab=find&method=university"],
  "src/lib/api/worldNews.ts": ["/release-manager"],
  "src/features/gig-experience/services/GigExperienceService.ts": [
    "/stage-equipment", "/schedule/calendar", "/todays-news",
  ],
};

describe("player follow-up actions", () => {
  for (const [file, links] of Object.entries(destinations)) {
    const source = readFileSync(file, "utf8");
    it.each(links)(file + " links to registered %s", (link) => {
      expect(source).toContain((file.endsWith(".tsx") ? "to=" : "href: ") + JSON.stringify(link));
      expect(router).toContain('path="' + link.slice(1).split("?")[0] + '"');
    });
  }
});
