import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

test("historical membership RPC retains named arguments and a valid dollar-quoted body", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20260713193000_band_roles_permissions_responsibilities.sql", import.meta.url), "utf8");
  const start = sql.indexOf("CREATE OR REPLACE FUNCTION public.is_active_band_member(");
  assert.notEqual(start, -1);
  const next = sql.indexOf("CREATE OR REPLACE FUNCTION ", start + 1);
  const definition = sql.slice(start, next === -1 ? undefined : next);
  assert.match(definition, /is_active_band_member\(target_band_id uuid, actor_user_id uuid DEFAULT auth\.uid\(\)\)/);
  const open = definition.match(/\bAS (\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$)\s*\n/);
  assert.ok(open, "valid opening dollar quote required");
  const rest = definition.slice(open.index + open[0].length);
  assert.ok(rest.trimEnd().endsWith(open[1] + ";"), "matching closing dollar quote required");
  assert.match(rest, /bm\.band_id = target_band_id AND bm\.user_id = actor_user_id/);
  assert.match(rest, /COALESCE\(bm\.member_status, 'active'\) = 'active'/);
});
