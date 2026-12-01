import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const files={
  "sql": "supabase/migrations/20261201204419_atomic_rehearsal_completion_receipts.sql",
  "worker": "supabase/functions/complete-rehearsals/index.ts",
  "manual": "src/components/performance/RehearsalsTab.tsx"
};
const read=key=>readFileSync(new URL("../"+files[key],import.meta.url),"utf8");
const checks=[
  [
    "receipt primary key",
    "sql",
    "rehearsal_id uuid PRIMARY KEY"
  ],
  [
    "receipt RLS",
    "sql",
    "ENABLE ROW LEVEL SECURITY"
  ],
  [
    "no direct client receipt access",
    "sql",
    "FROM PUBLIC, anon, authenticated"
  ],
  [
    "server-only RPC",
    "sql",
    "TO service_role;"
  ],
  [
    "locks session",
    "sql",
    "WHERE id=p_rehearsal_id FOR UPDATE"
  ],
  [
    "locks band",
    "sql",
    "WHERE id=r.band_id FOR UPDATE"
  ],
  [
    "due session",
    "sql",
    "r.scheduled_end > now()"
  ],
  [
    "duplicate guard",
    "sql",
    "q.rehearsal_id=r.id"
  ],
  [
    "payment proof",
    "sql",
    "FROM public.booking_payments p"
  ],
  [
    "refund check",
    "sql",
    "coalesce(p.refunded_amount_minor,0)=0"
  ],
  [
    "preserve XP cap",
    "sql",
    "v_minutes BETWEEN 30 AND 360"
  ],
  [
    "existing status triggers",
    "sql",
    "UPDATE public.band_rehearsals SET status='completed'"
  ],
  [
    "recovery-adjusted report",
    "sql",
    "'addedMinutes',coalesce(f.familiarity_minutes,0)-"
  ],
  [
    "receipt same transaction",
    "sql",
    "INSERT INTO private.rehearsal_completion_receipts("
  ],
  [
    "worker RPC",
    "worker",
    "'finalize_rehearsal_completion', { p_rehearsal_id: rehearsal.id }"
  ],
  [
    "duplicate worker skipped",
    "worker",
    "if (!settled) continue"
  ],
  [
    "cron auth retained",
    "worker",
    "verify_internal_cron_secret"
  ],
  [
    "player auth retained",
    "worker",
    "supabase.auth.getUser(bearer)"
  ],
  [
    "manual completion server route",
    "manual",
    "supabase.functions.invoke('complete-rehearsals'"
  ],
  [
    "manual account scoped",
    "manual",
    "body: { userId: activeProfile.user_id }"
  ],
  [
    "manual duplicate click guard",
    "manual",
    "disabled={completingId !== null}"
  ]
];
for (const [name,key,needle] of checks) test(name,()=>assert.ok(read(key).includes(needle)));
test("worker has no second reward writer",()=>assert.doesNotMatch(read("worker"),/\.from\('(bands|band_song_familiarity)'\)/));
test("manual handler never writes rehearsal rewards",()=>{const src=read("manual");const handler=src.slice(src.indexOf("const handleCompleteRehearsal"),src.indexOf("  if (loading)"));assert.ok(handler.length>0);assert.doesNotMatch(handler,/\.update\(|\.insert\(|\.upsert\(|\.delete\(/)});
