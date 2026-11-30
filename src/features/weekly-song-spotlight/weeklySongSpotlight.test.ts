import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { eligibleSpotlightProjects, spotlightPrompt, WEEKLY_SONG_PROMPTS } from "./weeklySongSpotlight";

describe("weekly song spotlight", () => {
  it("shows a stable prompt per week and rotates each Monday", () => {
    const current = spotlightPrompt("2026-11-30");
    expect(WEEKLY_SONG_PROMPTS).toContain(current);
    expect(spotlightPrompt("2026-11-30")).toBe(current);
    expect(spotlightPrompt("2026-12-07")).not.toBe(current);
  });

  it("accepts finished projects without requiring catalog conversion", () => {
    const projects = [
      { id: "1", title: "My first tune", status: "completed" },
      { id: "2", title: "Second tune", status: "converted" },
      { id: "3", title: "Unfinished", status: "writing" },
      { id: "4", title: "   ", status: "completed" },
      { id: "5", title: "Draft", status: "draft" },
    ];
    expect(eligibleSpotlightProjects(projects).map(({ id }) => id)).toEqual(["1", "2"]);
  });

  it("requires account ownership, protects private data, and makes entry reversible", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20261130124446_weekly_song_spotlight.sql"),
      "utf8",
    );
    expect(sql).toContain("w.status in ('completed', 'converted')");
    expect(sql).toContain("w.user_id = v_user_id and p.user_id = v_user_id");
    expect(sql).toContain("unique (week_start, user_id)");
    expect(sql).toContain("if v_owner_id = v_user_id");
    expect(sql).toContain("on delete cascade");
    expect(sql).toContain("update public.weekly_song_spotlight_entries e");
    expect(sql).toContain("withdrawn_at is null");
    expect(sql).toContain("set active = false");
    expect(sql).toContain("revoke all on public.weekly_song_spotlight_entries from public, anon, authenticated");
    expect(sql).toContain("revoke all on public.weekly_song_spotlight_cheers from public, anon, authenticated");
    expect(sql).not.toMatch(/select\s+w\.\*/i);
    expect(sql).not.toMatch(/\b(w\.lyrics|s\.audio_url|p\.email)\b/i);
  });
});
