import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261130131720_reconcile_songwriting_catalogue_completion.sql",
  "utf8",
);

describe("writing-completion catalogue reconciliation", () => {
  it("removes the legacy eager creation trigger so players can make the final-polish choice", () => {
    expect(migration).toContain("DROP TRIGGER on_songwriting_project_completed");
    expect(migration).toContain("create_song_from_completed_project()");
  });

  it("only links unique same-owner existing songs and never deletes or recreates them", () => {
    expect(migration).toContain("HAVING count(*) = 1");
    expect(migration).toContain("bool_and(s.user_id = p.user_id AND s.profile_id = p.profile_id)");
    expect(migration).toContain("SET song_id = m.existing_song_id");
    expect(migration).not.toMatch(/\b(?:DELETE\s+FROM|INSERT\s+INTO)\s+public\.songs\b/i);
  });

  it("rejects ambiguous future linkages instead of selecting an arbitrary song", () => {
    expect(migration).toContain("MULTIPLE_SONGS_FOR_WRITING_PROJECT_CONTACT_SUPPORT");
    expect(migration).toContain("count(*) FROM public.songs WHERE songwriting_project_id = NEW.id");
  });
});
