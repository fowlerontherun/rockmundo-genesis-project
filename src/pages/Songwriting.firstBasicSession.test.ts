import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/pages/Songwriting.tsx", "utf8");
const submit = source.slice(source.indexOf("const handleQuickCreateSubmit"), source.indexOf("const handleEdit ="));

describe("first basic song session wiring", () => {
  it("requires an explicit first-session submit action, not opening the basic form", () => {
    expect(submit).toContain('canStartFirstBasicSession && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-start-session") === "true"');
    expect(source).toContain("Save draft only");
    expect(source).toContain("Create & start 1-hour session");
    expect(source).toContain("projects.length === 0 && songsLoadedForProfile === profileId && songs.length === 0");
  });

  it("saves one draft before invoking the canonical one-hour balanced session mutation", () => {
    expect(submit.match(/createProject\.mutateAsync\(/g)).toHaveLength(1);
    expect(submit.indexOf("await createProject.mutateAsync")).toBeLessThan(submit.indexOf("await startSession.mutateAsync"));
    expect(submit).toContain('projectId: created.id, effortHours: 1, sessionType: "balanced"');
    expect(submit).toContain("latestQuickProfile.current === submittedProfile");
  });

  it("blocks duplicate submissions and preserves the saved draft on session failure", () => {
    expect(submit).toContain("if (quickCreateInFlight.current || !profileId) return");
    expect(submit).toContain("quickCreateInFlight.current = true");
    expect(submit.indexOf("setIsQuickCreateOpen(false)")).toBeLessThan(submit.indexOf("await startSession.mutateAsync"));
    expect(submit).toContain("Your song is saved. Check your writing desk before retrying the session.");
    expect(submit).toContain("quickCreateInFlight.current = false");
  });
});
