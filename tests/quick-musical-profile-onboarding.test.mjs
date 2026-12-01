import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const files = {
  "model": "src/features/player-discovery/musicalProfileSetup.ts",
  "form": "src/features/player-discovery/MusicalProfileSetup.tsx",
  "service": "src/services/playerProfileService.ts",
  "onboarding": "src/components/dashboard/GettingStartedPanel.tsx",
  "discovery": "src/pages/PlayerDiscovery.tsx"
};
const checks = [
  [
    "canonical instrument list",
    "model",
    "BAND_PERFORMANCE_ROLES.filter"
  ],
  [
    "canonical genres",
    "model",
    "(MUSIC_GENRES as readonly string[]).includes"
  ],
  [
    "explicit opt-in",
    "model",
    "visibility: draft.publish === true ? \"public\" : \"private\""
  ],
  [
    "private default",
    "model",
    "publish: false"
  ],
  [
    "hide city",
    "model",
    "show_city: false"
  ],
  [
    "hide login activity",
    "model",
    "show_last_active: false"
  ],
  [
    "hide online activity",
    "model",
    "show_online_status: false"
  ],
  [
    "character switch resets draft",
    "form",
    "key={userId + \":\" + profileId}"
  ],
  [
    "no setup over existing row",
    "form",
    "if (!existing.isSuccess || existing.data !== null) return null"
  ],
  [
    "initial setup insert only",
    "service",
    "supabase.from(\"player_profiles\" as any).insert(cleaned).select(\"*\").single()"
  ],
  [
    "uses existing validation",
    "service",
    "const cleaned = validatePlayerProfileUpdate(input)"
  ],
  [
    "no save until explicit submit",
    "form",
    "if (!save.isPending && canSaveMusicalProfile(draft)) save.mutate()"
  ],
  [
    "skip without saving",
    "form",
    "setExpanded(false); setDraft(emptyMusicalProfileDraft()); save.reset()"
  ],
  [
    "onboarding uses setup",
    "onboarding",
    "<MusicalProfileSetup userId={userId} profileId={profileId} />"
  ],
  [
    "discovery uses setup",
    "discovery",
    "<MusicalProfileSetup userId={profile?.user_id} profileId={profile?.id} />"
  ]
];
for (const [name, key, needle] of checks) test(name, () => assert.ok(readFileSync(new URL("../" + files[key], import.meta.url), "utf8").includes(needle)));
