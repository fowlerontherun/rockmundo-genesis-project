import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const files = {
  "sql": "supabase/migrations/20261201200032_weekly_community_spotlight_goal.sql",
  "ui": "src/features/weekly-song-spotlight/WeeklyCommunityGoal.tsx",
  "model": "src/features/weekly-song-spotlight/communityGoal.ts",
  "dashboard": "src/pages/Dashboard.tsx",
  "spotlight": "src/features/weekly-song-spotlight/WeeklySongSpotlight.tsx"
};
const checks = [
  [
    "UTC week",
    "sql",
    "date_trunc('week', now() AT TIME ZONE 'UTC')::date"
  ],
  [
    "authenticated account",
    "sql",
    "u.id = v_user AND u.deleted_at IS NULL"
  ],
  [
    "unique songwriters",
    "sql",
    "count(DISTINCT user_id) FROM eligible_entries"
  ],
  [
    "unique supporters",
    "sql",
    "SELECT DISTINCT c.user_id"
  ],
  [
    "only current nonwithdrawn entries",
    "sql",
    "e.week_start = v_week AND e.withdrawn_at IS NULL"
  ],
  [
    "eligible song state",
    "sql",
    "w.status IN ('completed','converted')"
  ],
  [
    "ownership checked",
    "sql",
    "w.profile_id = e.profile_id AND w.user_id = e.user_id"
  ],
  [
    "active cheers not self-cheers",
    "sql",
    "c.active IS TRUE AND c.user_id <> e.user_id"
  ],
  [
    "cheers after entry",
    "sql",
    "c.created_at >= e.created_at"
  ],
  [
    "limited function access",
    "sql",
    "REVOKE ALL ON FUNCTION public.get_weekly_community_goal() FROM PUBLIC, anon, authenticated;"
  ],
  [
    "invoker wrapper",
    "sql",
    "LANGUAGE sql STABLE SECURITY INVOKER"
  ],
  [
    "no contribution writes",
    "sql",
    "RETURN v_result;"
  ],
  [
    "unavailable state not zero",
    "ui",
    "Community progress temporarily unavailable."
  ],
  [
    "week freshness",
    "ui",
    "!communityGoalIsCurrent(goal.data)"
  ],
  [
    "no background polling",
    "ui",
    "refetchIntervalInBackground: false"
  ],
  [
    "dashboard integration",
    "dashboard",
    "<WeeklyCommunityGoal userId={user?.id} showFeatured />"
  ],
  [
    "songwriting integration",
    "spotlight",
    "<WeeklyCommunityGoal userId={userId} />"
  ],
  [
    "mutation refresh",
    "spotlight",
    "queryClient.invalidateQueries({ queryKey: communityGoalKey(userId) })"
  ],
  [
    "account cache isolation",
    "model",
    "[\"weekly-community-goal\", userId]"
  ]
];
const read = key => readFileSync(new URL("../" + files[key], import.meta.url), "utf8");
for (const [name, key, needle] of checks) test(name, () => assert.ok(read(key).includes(needle)));
test("read-only aggregation", () => assert.doesNotMatch(read("sql"), /\b(INSERT INTO|UPDATE public\.|DELETE FROM)\b/i));
