import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const paths={"hook":"src/hooks/useAutoRehearsalCompletion.ts","worker":"supabase/functions/complete-rehearsals/index.ts"};
const read=key=>readFileSync(new URL("../"+paths[key],import.meta.url),"utf8");
const checks=[
  [
    "hook",
    "supabase.functions.invoke('complete-rehearsals'"
  ],
  [
    "hook",
    "Server completion unavailable; leaving rehearsals for retry"
  ],
  [
    "worker",
    "supabase.auth.getUser(bearer)"
  ],
  [
    "worker",
    "userId !== auth.user.id"
  ],
  [
    "worker",
    "verify_internal_cron_secret"
  ],
  [
    "worker",
    "bearer === supabaseKey"
  ],
  [
    "worker",
    ".eq('is_active', true).is('deleted_at', null).is('died_at', null)"
  ],
  [
    "worker",
    ".eq('member_status', 'active').in('profile_id', profileIds)"
  ],
  [
    "worker",
    ".eq('id', rehearsal.id)\n          .eq('status', 'in_progress')"
  ],
  [
    "worker",
    ".select('id').maybeSingle()"
  ],
  [
    "worker",
    "if (!settled) continue"
  ]
];
for (const [key,needle] of checks) test(key+": "+needle,()=>assert.ok(read(key).includes(needle)));
test("browser never settles rehearsal data directly",()=>assert.doesNotMatch(read("hook"),/\.from\(|completeRehearsalsFallback|directDatabaseUpdate/));
test("lost completion race stops before song and chemistry updates",()=>assert.ok(read("worker").indexOf("if (!settled) continue")<read("worker").indexOf("// Get songs to update")));
