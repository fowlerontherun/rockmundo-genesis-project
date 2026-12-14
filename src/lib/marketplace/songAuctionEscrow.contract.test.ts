import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("supabase/migrations/20261202200500_funded_song_auction_escrow.sql", "utf8");
const hook = readFileSync("src/hooks/useSongAuctions.ts", "utf8");
const harness = readFileSync("supabase/tests/song_auction_escrow_harness.sql", "utf8");

describe("funded song auction escrow (#4230)", () => {
  it("keeps one protected hold per listing and does not back-charge legacy bids", () => {
    expect(sql).toContain("listing_id uuid PRIMARY KEY");
    expect(sql).toContain("bid_id uuid NOT NULL UNIQUE");
    expect(sql).toContain("ALTER TABLE public.song_auction_escrow ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON TABLE public.song_auction_escrow FROM PUBLIC, anon, authenticated, service_role");
    expect(sql).toContain("has_funded_bid boolean NOT NULL DEFAULT false");
    expect(sql).toContain("song_auction_bid_state_server_only");
  });
  it("serializes holds and refuses forged identities, stale prices and unfunded wins", () => {
    expect(sql).toContain("where id=p_listing_id for update");
    expect(sql).toContain("order by id for update");
    expect(sql).toContain("song_bid_profile_not_owned");
    expect(sql).toContain("cash=cash-p_bid_amount");
    expect(sql).toContain("v_hold.bid_id is distinct from v_bid.id");
    expect(sql).toContain("delete from public.song_auction_escrow where listing_id=p_listing_id and bid_id=v_bid.id");
    expect(sql).toContain("v_listing.current_bid IS DISTINCT FROM p_expected_bid");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.settle_song_marketplace_sale_atomic(uuid,uuid,text) TO service_role;");
    expect(hook).toContain('rpc("accept_funded_song_auction_bid"');
  });
  it("releases holds on every non-winning terminal path and schedules expiry", () => {
    expect(sql).toContain("NEW.listing_status IN ('sold','cancelled','expired')");
    expect(sql).toContain("cash=cash+v_hold.amount");
    expect(sql).toContain("FOR UPDATE SKIP LOCKED");
    expect(sql).toContain("rockmundo_song_auction_expiry");
    expect(sql).toContain("p_sale_price<>v_price");
  });
  it("retains rollback coverage for wallet conservation and retries", () => {
    for (const check of [
      "retry_double_debit", "failed_bid_released_existing_hold", "outbid_refund_incorrect",
      "stale_price_accepted", "escrow_settlement_incorrect", "duplicate_sale_succeeded",
      "cancel_refund_replayed", "expiry_refund_incorrect", "buyout_hold_reuse_incorrect",
      "terminal_auction_leaked_escrow", "ROLLBACK;",
    ]) expect(harness).toContain(check);
  });
});
