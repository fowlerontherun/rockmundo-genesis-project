import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const files = {
  "sql": "supabase/migrations/20261201194546_restore_opt_in_discovery_filters.sql",
  "page": "src/pages/PlayerDiscovery.tsx",
  "editor": "src/pages/PlayerProfileEdit.tsx",
  "card": "src/features/player-discovery/components/PlayerDiscoveryCard.tsx",
  "dashboard": "src/pages/Dashboard.tsx",
  "app": "src/App.tsx"
};
const checks = [
  [
    "viewer ownership",
    "sql",
    "p.id=v_viewer AND p.user_id=auth.uid()"
  ],
  [
    "private profiles excluded before pagination",
    "sql",
    "privacy.profile_visibility::text='public'"
  ],
  [
    "public opt-in required except general browsing",
    "sql",
    "social.visibility::text='public' OR (social.profile_id IS NULL AND v_mode='all')"
  ],
  [
    "instrument visibility enforced",
    "sql",
    "v_instrument IS NULL OR (social.show_skills AND social.skill_visibility::text <> 'hidden'"
  ],
  [
    "band consent",
    "sql",
    "v_mode<>'band-recruitment' OR social.looking_for_band"
  ],
  [
    "collaboration consent",
    "sql",
    "v_mode<>'collaboration' OR social.available_for_collaboration"
  ],
  [
    "match ranking before pagination",
    "sql",
    "CASE WHEN v_sort IN ('best-match','relevant-skill') THEN cardinality(match_reasons) END"
  ],
  [
    "account block guard",
    "sql",
    "NOT public._social_blocked(v_viewer,p.id)"
  ],
  [
    "restricted RPC",
    "sql",
    "FROM PUBLIC,anon,authenticated;"
  ],
  [
    "private editor default",
    "editor",
    "visibility: \"private\""
  ],
  [
    "setup route",
    "page",
    "<Link to=\"/character/profile/edit\">Set my availability</Link>"
  ],
  [
    "existing dashboard shortcut",
    "dashboard",
    "to=\"/social/players/discover?mode=musicians\""
  ],
  [
    "correct route",
    "app",
    "path=\"social/players/discover\""
  ],
  [
    "match details instead of percentage",
    "card",
    "player.match.reasons.length > 0"
  ],
  [
    "activity not advertised as live presence",
    "card",
    "\"Signed in recently\""
  ]
];
const read = key => readFileSync(new URL("../" + files[key], import.meta.url), "utf8");
for (const [name, key, needle] of checks) test(name, () => assert.ok(read(key).includes(needle)));
test("no fabricated matching percentages", () => {
  assert.ok(!read("card").includes("% match"));
  assert.ok(!read("sql").includes("'percentage',50"));
});
