import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const readPage = (path: string) => readFileSync(join("src/pages", path), "utf8");

const pageFiles = (directory = "src/pages"): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? pageFiles(path) : path.endsWith(".tsx") ? [path] : [];
  });

describe("remaining page section panels", () => {
  it.each([
    ["HallOfFame.tsx", 'useSectionTab<SortType>("fame"', ["fame", "wealth", "songs", "gigs"]],
    ["Journal.tsx", 'useSectionTab<JournalFilterType>("all"', ["all", "milestone", "note"]],
    ["Gettit.tsx", 'useSectionTab<SortType>("hot"', ["hot", "new", "top"]],
    ["Admin.tsx", 'useSectionTab("all"', ["all"]],
    ["CompetitiveCharts.tsx", 'useSectionTab("streams"', ["streams", "digital", "cd", "vinyl", "records"]],
  ])("%s uses tappable panels backed by the page address", (path, hook, tabs) => {
    const source = readPage(path);
    expect(source).toContain("SummaryTabsList");
    expect(source).toContain(hook);
    expect(source).not.toMatch(/<TabsList|<TabsTrigger/);
    for (const tab of tabs) {
      expect(source).toContain(`tab="${tab}"`);
    }
  });

  it("keeps raw tab strips only for the Dashboard and Schedule day pickers", () => {
    const remaining = pageFiles()
      .filter((path) => /<TabsList|<TabsTrigger/.test(readFileSync(path, "utf8")))
      .sort();

    expect(remaining).toEqual(["src/pages/Dashboard.tsx", "src/pages/Schedule.tsx"]);
  });
});
