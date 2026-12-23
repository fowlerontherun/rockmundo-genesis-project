import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dashboard = readFileSync("src/pages/Dashboard.tsx", "utf8");
const goals = dashboard.slice(dashboard.indexOf("const GoalsProgressPanel"), dashboard.indexOf("const goals = data ? generatePlayerGoals(data)"));

describe("dashboard goals character scope", () => {
  it("only credits active character catalogue and active band release evidence", () => {
    expect(goals).toContain('.from("songs").select("id, status").eq("profile_id", profileId).or("archived.is.null,archived.eq.false")');
    expect(goals).toContain('.from("band_members").select("band_id").eq("profile_id", profileId).eq("member_status", "active")');
    expect(goals).toContain('.from("releases").select("id").in("band_id", bandIds).eq("release_status", "released")');
    expect(goals).toContain('song:songs!inner(profile_id), release:releases!release_songs_release_id_fkey!inner(release_status,band_id)');
    expect(goals).toContain('.eq("song.profile_id", profileId)');
    expect(goals).toContain('.eq("release.release_status", "released")');
    expect(goals).toContain('.is("release.band_id", null)');
    expect(goals).not.toContain('user_id.eq.');
    expect(goals).not.toContain('.eq("user_id", userId)');
  });

  it("counts completed songwriting and distinguishes a failed data query from an empty catalogue", () => {
    expect(goals).toContain('["draft", "completed"].includes(song.status)');
    expect(goals).toContain("if (songsResult.error) throw songsResult.error;");
    expect(goals).toContain("if (personalReleaseResult.error) throw personalReleaseResult.error;");
    expect(goals).toContain("if (bandReleaseResult.error) throw bandReleaseResult.error;");
  });
});
