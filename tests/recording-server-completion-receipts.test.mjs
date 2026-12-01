import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql = readFileSync(new URL("../supabase/migrations/20261201203307_recording_server_completion_receipts.sql", import.meta.url), "utf8");
const checks = [
  [
    "one receipt per session",
    "session_id uuid PRIMARY KEY"
  ],
  [
    "private storage",
    "CREATE TABLE IF NOT EXISTS private.recording_completion_receipts"
  ],
  [
    "RLS",
    "ENABLE ROW LEVEL SECURITY"
  ],
  [
    "no client access",
    "FROM PUBLIC, anon, authenticated;"
  ],
  [
    "server authorization",
    "IS DISTINCT FROM 'service_role'"
  ],
  [
    "null claim rejection",
    "IF p_session_id IS NULL OR p_claim_id IS NULL THEN RETURN false; END IF;"
  ],
  [
    "row lock",
    "WHERE id=p_session_id FOR UPDATE;"
  ],
  [
    "claim match",
    "v_booking.completion_claim_id IS DISTINCT FROM p_claim_id"
  ],
  [
    "lease expiry",
    "v_booking.completion_claim_expires_at <= now()"
  ],
  [
    "due session",
    "v_booking.scheduled_end IS NULL OR v_booking.scheduled_end > now()"
  ],
  [
    "duplicate receipt guard",
    "OR EXISTS (SELECT 1 FROM private.recording_completion_receipts r WHERE r.session_id=p_session_id)"
  ],
  [
    "protected starter proof",
    "FROM private.first_song_starter_receipts r"
  ],
  [
    "starter binding",
    "r.profile_id=v_booking.profile_id AND r.rehearsed_song_id=v_booking.song_id"
  ],
  [
    "no charge starter",
    "v_booking.band_id IS NULL AND v_booking.total_cost=0"
  ],
  [
    "protected payment proof",
    "FROM public.booking_payments b"
  ],
  [
    "refund exclusion",
    "coalesce(b.refunded_amount_minor,0)=0 AND b.refunded_at IS NULL"
  ],
  [
    "protected XP evidence",
    "FROM public.recording_xp_grants x"
  ],
  [
    "legacy path retained",
    "v_funding text := 'unverified'"
  ],
  [
    "preserve morale",
    "UPDATE public.bands SET morale=least(100,coalesce(morale,50)+v_boost)"
  ],
  [
    "server only finalize",
    "GRANT EXECUTE ON FUNCTION public.finalize_recording_completion(uuid,uuid) TO service_role;"
  ]
];
for (const [name, needle] of checks) test(name, () => assert.ok(sql.includes(needle)));
test("receipt is written after status change in the same RPC", () => assert.ok(sql.indexOf("INSERT INTO private.recording_completion_receipts (") > sql.indexOf("UPDATE public.recording_sessions SET status='completed'")));
