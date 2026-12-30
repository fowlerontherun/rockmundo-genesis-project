import { expect, it } from "vitest";
import { invalidSongOwner, migrationSql } from "./migrationSql";

it.each(["s.user_id", "songs . USER_ID", '"s"."user_id"', "public.songs.user_id"])(
  "rejects invalid song ownership through %s", reference => {
    expect(migrationSql("-- explanation\nSELECT " + reference)).toMatch(invalidSongOwner);
  },
);

it("distinguishes valid profile joins and retains commands inside functions", () => {
  expect(migrationSql("-- songs.user_id\nSELECT profiles.user_id, player_skills.user_id")).not.toMatch(invalidSongOwner);
  expect(migrationSql("  -- CASCADE\nDO $$ BEGIN\n  EXECUTE 'DROP VIEW v CASCADE'; END $$;"))
    .toContain("DROP VIEW v CASCADE");
});
