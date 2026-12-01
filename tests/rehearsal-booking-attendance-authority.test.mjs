import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261201210102_rehearsal_booking_attendance_authority.sql",import.meta.url),"utf8");
const checks=[
  [
    "both rehearsal tables",
    "ON TABLE public.band_rehearsals, public.band_rehearsal_participants"
  ],
  [
    "revoke all client write modes",
    "REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER"
  ],
  [
    "private helpers",
    "public.capture_contributions_for_rehearsal(uuid) FROM PUBLIC, anon, authenticated"
  ],
  [
    "attendance actions",
    "public.finalise_rehearsal_attendance(uuid,jsonb)"
  ],
  [
    "correction actions",
    "public.resolve_rehearsal_attendance_correction(uuid,text,text)"
  ],
  [
    "authenticated action grant",
    "TO authenticated;"
  ],
  [
    "payment join",
    "bp.booking_id=r.id AND bp.booking_type='rehearsal'"
  ],
  [
    "payer match",
    "bp.band_id=r.band_id AND bp.profile_id=r.payment_profile_id"
  ],
  [
    "funding key",
    "bp.idempotency_key=r.funding_idempotency_key"
  ],
  [
    "payment source",
    "bp.payment_source=r.payment_source"
  ],
  [
    "payment cost",
    "bp.amount_minor>0 AND bp.amount_minor=r.total_cost::bigint*100"
  ],
  [
    "refund exclusion",
    "coalesce(bp.refunded_amount_minor,0)=0 AND bp.refunded_at IS NULL"
  ],
  [
    "due session",
    "r.scheduled_end > r.scheduled_start AND r.scheduled_end <= now()"
  ],
  [
    "service helper",
    "GRANT EXECUTE ON FUNCTION public.is_verified_rehearsal_learning_completion(uuid) TO service_role;"
  ],
  [
    "effective column privileges",
    "has_any_column_privilege(v_role,v_table,'UPDATE')"
  ],
  [
    "reads preserved",
    "has_table_privilege('authenticated',v_table,'SELECT')"
  ],
  [
    "server access",
    "has_table_privilege('service_role',v_table,'UPDATE')"
  ],
  [
    "RLS retained",
    "AND relrowsecurity"
  ]
];
for (const [name,needle] of checks) test(name,()=>assert.ok(sql.includes(needle)));
test("no historical row rewrite",()=>assert.doesNotMatch(sql,/\b(INSERT INTO|UPDATE public\.band_rehearsals SET|DELETE FROM)\b/i));
