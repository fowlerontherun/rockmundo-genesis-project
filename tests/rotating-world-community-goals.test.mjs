import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const files = {
  "sql": "supabase/migrations/20261201201308_rotating_world_community_goals.sql",
  "model": "src/features/weekly-song-spotlight/communityGoal.ts",
  "ui": "src/features/weekly-song-spotlight/WeeklyCommunityGoal.tsx",
  "dashboard": "src/pages/Dashboard.tsx",
  "spotlight": "src/features/weekly-song-spotlight/WeeklySongSpotlight.tsx",
  "app": "src/App.tsx"
};
const checks = [
  [
    "initial week preserved",
    "sql",
    "p_week >= DATE '2026-12-07'"
  ],
  [
    "weekly rotation",
    "sql",
    "((p_week - DATE '2026-11-30') / 7) % 2 = 1"
  ],
  [
    "unique bands",
    "sql",
    "count(DISTINCT go.band_id)"
  ],
  [
    "completed outcome",
    "sql",
    "g.status = 'completed' AND g.cancelled_at IS NULL"
  ],
  [
    "actual performed lineup",
    "sql",
    "gp.lineup_status = 'performed' AND gp.performed_at IS NOT NULL"
  ],
  [
    "matching bands",
    "sql",
    "gp.gig_id = g.id AND gp.band_id = g.band_id"
  ],
  [
    "completed within week",
    "sql",
    "go.completed_at < ((p_week + 7)::timestamp AT TIME ZONE 'UTC')"
  ],
  [
    "no future completion",
    "sql",
    "go.completed_at <= now()"
  ],
  [
    "real accounts",
    "sql",
    "NOT coalesce(u.is_anonymous,false)"
  ],
  [
    "no city objective requirement",
    "sql",
    "v.city_id IS NOT NULL"
  ],
  [
    "respect source kill switch",
    "sql",
    "WHERE action_type = 'gig:verified_performance'"
  ],
  [
    "paused does not report zero",
    "sql",
    "ELSE NULL END"
  ],
  [
    "auth check reused",
    "sql",
    "v_base := community_goal_private.get_weekly_community_goal()"
  ],
  [
    "no arbitrary week exposure",
    "sql",
    "count_live_music_bands(date) FROM PUBLIC, anon, authenticated"
  ],
  [
    "public invoker",
    "sql",
    "LANGUAGE sql STABLE SECURITY INVOKER"
  ],
  [
    "preserve original data",
    "sql",
    "RETURN v_base || jsonb_build_object('featured',v_feature)"
  ],
  [
    "validate new shape",
    "model",
    "isFeaturedCommunityGoal(g.featured)"
  ],
  [
    "dashboard only feature view",
    "dashboard",
    "<WeeklyCommunityGoal userId={user?.id} showFeatured />"
  ],
  [
    "Spotlight remains",
    "spotlight",
    "<WeeklyCommunityGoal userId={userId} />"
  ],
  [
    "paused UI",
    "ui",
    "feature.status === \"paused\""
  ],
  [
    "active progress",
    "ui",
    "goalPercent(feature.bands, feature.target)"
  ],
  [
    "gig route",
    "ui",
    "<Link to=\"/gig-booking\">"
  ],
  [
    "registered gig route",
    "app",
    "path=\"gig-booking\""
  ]
];
const read = key => readFileSync(new URL("../" + files[key], import.meta.url), "utf8");
for (const [name,key,needle] of checks) test(name, () => assert.ok(read(key).includes(needle)));
test("read-only and not restricted to active city objectives", () => {
  assert.doesNotMatch(read("sql"), /\b(INSERT INTO|UPDATE public\.|DELETE FROM)\b/i);
  assert.doesNotMatch(read("sql"), /JOIN public\.scene_challenge_(cycles|objectives)/i);
});
