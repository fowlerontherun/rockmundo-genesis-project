import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20270102121000_c68f1cce-baf0-44e8-9c33-26ff936a17a6.sql"),
  "utf8",
);

describe("start_songwriting_session stale activity rule", () => {
  it("only lets an activity that has not ended yet block a new session", () => {
    const replacement = migration.match(/v_new text := \$n\$(.*?)\$n\$;/s)?.[1] ?? "";
    expect(replacement).toContain("status = 'in_progress'");
    expect(replacement).toContain("scheduled_end > v_start");
  });

  it("fails loudly instead of silently skipping when the check is missing", () => {
    expect(migration).toContain("RAISE EXCEPTION 'start_songwriting_session: expected in-progress activity check not found'");
  });
});
