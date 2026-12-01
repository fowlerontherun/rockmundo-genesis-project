import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const sql = read("../supabase/migrations/20261201192058_player_return_context.sql");
const card = read("../src/features/career-resume/CareerResumeCard.tsx");
test("RPC uses only the authenticated account, never today's recorded open", () => {
  assert.match(sql, /v_user_id uuid := auth\.uid\(\)/);
  assert.match(sql, /d\.user_id = v_user_id AND d\.activity_date < v_today/);
  assert.match(sql, /v_today - v_previous >= 7/);
  assert.match(sql, /v_previous IS NULL AND v_today - v_signup >= 7/);
  assert.match(sql, /v_kind := 'established'/);
  assert.match(sql, /SECURITY INVOKER/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.get_player_return_context\(\) FROM PUBLIC, anon, authenticated/);
  assert.doesNotMatch(sql, /INSERT INTO public\.player_engagement_days/i);
});
test("resume queries are character-scoped and failures are non-blocking", () => {
  assert.equal((card.match(/\.eq\("profile_id", profileId\)/g) || []).length, 3);
  assert.match(card, /if \(!eligible \|\| !key \|\| snapshot\.isError \|\| !snapshot\.data\) return null/);
  assert.match(card, /context\.data\?\.kind === "returning" \? "Welcome back to RockMundo" : "Pick up your music career"/);
  assert.match(read("../src/pages/Dashboard.tsx"), /<CareerResumeCard userId=\{user\?\.id\} profileId=\{profile\?\.id\} \/>/);
});
