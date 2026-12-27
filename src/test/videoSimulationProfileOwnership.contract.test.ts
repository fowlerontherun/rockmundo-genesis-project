import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Settlement is now a single SQL transaction. Test the current authority,
// rather than requiring the worker to perform the old non-atomic updates.
const worker = readFileSync(resolve(process.cwd(), "supabase/functions/simulate-video-views/index.ts"), "utf8");
const settlement = readFileSync(resolve(process.cwd(), "supabase/migrations/20261026100500_video_atomic_daily_receipts.sql"), "utf8");

describe("video simulation profile ownership", () => {
  it("selects the owning song profile and credits exactly that character in the SQL transaction", () => {
    expect(worker).toContain("quality_score, hype, band_id, profile_id)");
    expect(worker).toContain('client.rpc("settle_daily_video",');
    expect(settlement).toContain("SELECT s.id,s.profile_id,s.user_id,s.band_id INTO v_song");
    expect(settlement).toContain("WHERE id=v_song.profile_id AND user_id=v_song.user_id");
    expect(settlement).toMatch(/UPDATE public\.profiles SET cash[\s\S]*?WHERE id=v_song\.profile_id;/);
    expect(worker).not.toMatch(/\.eq\(["']user_id["'],\s*song\.user_id\)/);
    expect(worker).not.toMatch(/\.from\(["']profiles["']\)\s*\.update\(/);
  });

  it("fails closed before simulation and rejects missing or mismatched ownership at settlement", () => {
    const preflight = worker.indexOf("if (!song?.profile_id)");
    const failure = worker.indexOf("has no owning song profile to credit");
    const settle = worker.indexOf('client.rpc("settle_daily_video",');
    expect(preflight).toBeGreaterThan(0);
    expect(failure).toBeGreaterThan(preflight);
    expect(settle).toBeGreaterThan(failure);
    const ownerCheck = settlement.indexOf("IF v_song.profile_id IS NULL OR NOT EXISTS");
    const rejection = settlement.indexOf("Song creator profile missing or mismatched");
    const firstWrite = settlement.indexOf("INSERT INTO public.video_royalty_carry");
    expect(ownerCheck).toBeGreaterThan(0);
    expect(rejection).toBeGreaterThan(ownerCheck);
    expect(firstWrite).toBeGreaterThan(rejection);
    expect(worker).toContain('client.rpc("fail_daily_video",');
  });

  it("requires service-role or Vault-backed scheduler authentication", () => {
    expect(worker).toContain('req.headers.get("x-cron-secret")');
    expect(worker).toContain('verify_internal_cron_secret');
    expect(settlement).toContain("REVOKE ALL ON FUNCTION public.settle_daily_video(date,uuid,bigint,integer,integer,boolean) FROM PUBLIC,anon,authenticated;");
    expect(settlement).toContain("GRANT EXECUTE ON FUNCTION public.settle_daily_video(date,uuid,bigint,integer,integer,boolean) TO service_role;");
  });
});
