import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const education = readFileSync("src/pages/Education.tsx", "utf8");
const overview = readFileSync("src/features/education/components/EducationOverviewTab.tsx", "utf8");
const explore = readFileSync("src/features/education/components/EducationExploreTab.tsx", "utf8");
const skills = readFileSync("src/pages/SkillsPage.tsx", "utf8");

describe("Education and skills overview navigation", () => {
  it("preserves the three education sections and their detail views", () => {
    const values = [...education.matchAll(/<SummaryTab tab="([^"]+)"/g)].map(match => match[1]);
    expect(values).toEqual(["overview", "skills", "find"]);
    for (const value of values) expect(education).toContain(`<TabsContent value="${value}"`);
  });
  it("uses actionable shared metric panels with valid destinations on both layouts", () => {
    expect(overview.match(/<OverviewPanel title=/g)).toHaveLength(4);
    for (const id of ["education-current-learning", "education-certificates"]) {
      expect(overview).toContain(`getElementById("${id}")`);
      expect(overview).toContain(`id="${id}"`);
    }
    expect(overview).toContain('isMobile ? "/mobile/progression" : "/skills"');
    expect(overview).toContain('incomplete ? "Unavailable"');
  });
  it("retains all five learning methods and skill prerequisite verification", () => {
    for (const method of ["books", "university", "videos", "mentors", "players"]) {
      expect(explore).toContain(`value: "${method}"`);
      expect(explore).toContain(`method === "${method}"`);
    }
    expect(explore).toContain("useSkillTierAccess");
    expect(explore).toContain('aria-current={method === item.value ? "page" : undefined}');
  });
  it("loads quest events and claims only in the Goals view", () => {
    expect(skills).toContain('useSkillQuestEvents(activeTab === "goals" ? profileId : null)');
    expect(skills).toContain('useSkillQuestRewardClaims(activeTab === "goals" ? profileId : null)');
    expect(skills).toContain('<TabsContent value="goals"');
  });
});
