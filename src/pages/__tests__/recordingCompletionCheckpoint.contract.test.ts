import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
const worker=readFileSync(fileURLToPath(new URL("../../../supabase/functions/complete-recording-sessions/index.ts",import.meta.url)),"utf8");
const migration=readFileSync(fileURLToPath(new URL("../../../supabase/migrations/20261015124500_recording_refund_claims_and_unique_takes.sql",import.meta.url)),"utf8");
describe("recording completion checkpoint",()=>{
 it("does not set terminal status before song update",()=>{
  const update=worker.indexOf("if (songUpdateError) throw songUpdateError");
  const verify=worker.indexOf("recording_song_update_not_confirmed");
  const award=worker.indexOf("'award_recording_xp_atomic'");
  const finalize=worker.indexOf("'finalize_recording_completion'");
  expect(update).toBeGreaterThan(0);
  expect(verify).toBeGreaterThan(update);
  expect(award).toBeGreaterThan(verify);
  expect(finalize).toBeGreaterThan(award);
  expect(worker).toContain("if (createError) throw createError");
  expect(worker).toContain("if (linkError) throw linkError");
  expect(worker).not.toContain("status: 'completed'");
  const authority=migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION public.finalize_recording_completion("));
  expect(authority).toContain("v_booking.completion_claim_id IS DISTINCT FROM p_claim_id");
  expect(authority).toContain("v_booking.completion_claim_expires_at <= now()");
  expect(authority).toContain("SET status='completed'");
 });
 it("stops on missing booked songs or lookup failures before awarding",()=>{
  expect(worker).toContain("if (songRowsError) throw songRowsError");
  expect(worker.indexOf("recording_booked_song_missing")).toBeGreaterThan(0);
  expect(worker.indexOf("recording_booked_song_missing")).toBeLessThan(worker.indexOf("'award_recording_xp_atomic'"));
  expect(worker).toContain("if (completionClaimId)");
  expect(worker).toContain("'release_recording_completion'");
 });
 it("uses the exact original solo booking identity and never falls back to a sibling",()=>{
  expect(worker).toContain("const soloProfileId = session.band_id ? null : session.profile_id");
  expect(worker).toContain("recording_solo_booking_identity_missing");
  expect(worker).toContain(".eq('id', soloProfileId).eq('user_id', session.user_id).maybeSingle()");
  expect(worker).toContain("if (soloLocationError) throw soloLocationError");
  expect(worker).toContain("recording_solo_booking_identity_mismatch");
  expect(worker).toContain("profile_id: soloProfileId, user_id: session.user_id");
  expect(worker).not.toContain("activeSoloProfile");
  expect(worker).not.toContain("soloProfileId = activeProfile");
  expect(worker.match(/const soloProfileId =/g)).toHaveLength(1);
 });
});
