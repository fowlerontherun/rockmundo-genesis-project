import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = readFileSync("src/App.tsx", "utf8");
const social = readFileSync("src/pages/SocialHub.tsx", "utf8");
const friends = readFileSync("src/pages/Friends.tsx", "utf8");
const relationships = readFileSync("src/pages/Relationships.tsx", "utf8");
const frinder = readFileSync("src/features/relationships/Frinder.tsx", "utf8");
const family = readFileSync("src/pages/family/FamilyTimeline.tsx", "utf8");

describe("Relationship workspace navigation", () => {
  it("exposes the full workspace without replacing the dedicated friends page", () => {
    expect(app).toContain('path="social/relationships" element={<Relationships />}');
    expect(app).toContain('path="social/friends" element={<FriendsPage />}');
    expect(social).toContain('to="/social/friends?tab=incoming"');
    expect(friends).toContain('params.get("tab")');
    expect(friends).toContain('<TabsContent value="incoming">');
  });
  it("provides direct links for every major relationship area", () => {
    for (const tab of ["network", "romance", "legacy", "frinder"]) {
      expect(social).toContain(`/social/relationships?tab=${tab}`);
      expect(relationships).toContain(`<SummaryTab tab="${tab}"`);
      expect(relationships).toContain(`<TabsContent value="${tab}"`);
    }
    expect(family).toContain('/social/relationships?tab=legacy');
  });
  it("isolates character-specific state and defers optional friend activity", () => {
    expect(relationships).toContain('key={profileId ?? "no-profile"}');
    expect(relationships).toContain("profileId !== activeProfileId");
    expect(relationships).toContain("{activityOpen &&");
    expect(relationships).toContain("onToggle={event => setActivityOpen(event.currentTarget.open)}");
  });
  it("keeps player and NPC discovery separate and preserves opt-in consent", () => {
    expect(frinder).toContain('aria-pressed={!players}');
    expect(frinder).toContain('aria-pressed={players}');
    expect(frinder).toContain('players ? <PlayerDeck');
    expect(frinder).toContain('disabled={!adult}');
    expect(frinder).toContain('send("join_adult"');
  });
});
