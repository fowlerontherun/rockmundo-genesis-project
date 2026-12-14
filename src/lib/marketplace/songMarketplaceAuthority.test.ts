import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261019072928_atomic_authenticated_song_marketplace_sales.sql",
  "utf8",
);
const containment = readFileSync(
  "supabase/migrations/20261019072647_revoke_unauthorised_song_marketplace_settlement.sql",
  "utf8",
);
const guard = readFileSync(
  "supabase/migrations/20261019074057_suspend_unescrowed_song_marketplace_auction_acceptance.sql",
  "utf8",
);
const songGuard = readFileSync(
  "supabase/migrations/20261019073828_reject_private_sale_of_band_and_archived_songs.sql",
  "utf8",
);
const harness = readFileSync(
  "supabase/tests/song_marketplace_atomic_authority_harness.sql",
  "utf8",
);
const client = readFileSync("src/hooks/useSongAuctions.ts", "utf8");

describe("marketplace sale authority (#4229)", () => {
  it("does not expose legacy caller-supplied purchase amount or buyer ID", () => {
    expect(containment).toContain(
      "revoke all on function public.complete_song_sale(uuid,uuid,numeric) from public,anon,authenticated;",
    );
    expect(containment).toContain(
      "revoke all on function public.place_song_bid(uuid,uuid,numeric) from public,anon,authenticated;",
    );
    expect(migration).toContain("revoke insert on public.marketplace_transactions");
    expect(migration).toContain("revoke insert on public.marketplace_bids");
    // The buy-now UI uses the secured, price-consent-checked server RPC via a
    // receipt-verifying helper rather than a raw unvalidated mutation.
    expect(client).toContain("settleSongPurchase(");
    expect(client).not.toContain('supabase.rpc("complete_song_sale"');
    expect(client).not.toContain("p_buyer_user_id:");
    expect(client).not.toContain("p_sale_price:");
    expect(client).not.toContain('supabase.rpc("place_song_bid"');
  });

  it("derives the buyer character and sale price, and settles under a lock", () => {
    // The new RPC is additive and is used only where server-authorised.
    // The new funded acceptance RPC requires the seller's displayed price.
    expect(client).toContain('rpc("accept_funded_song_auction_bid"');
    expect(client).not.toContain('p_action: "accept_bid"');
    expect(migration).toContain("settle_song_marketplace_sale_atomic");
    expect(migration).toContain("v_account uuid:=auth.uid()");
    expect(migration).toContain("v_listing.listing_type='fixed_price'");
    expect(migration).toContain("v_price:=v_listing.asking_price");
    expect(migration).toContain("v_price:=v_listing.buyout_price");
    expect(migration).toContain("v_price:=v_bid.bid_amount");
    expect(migration).toContain("where id=p_listing_id for update");
    expect(migration).toContain("marketplace_one_completed_sale_per_listing_20261019");
    expect(migration).toContain("where id=v_buyer_profile_id and cash>=v_price");
    expect(migration).toContain("where id=v_seller_profile_id");
    expect(migration).toContain("v_song.user_id<>v_listing.seller_user_id");
  });

  it("binds auction bids to a real authenticated character", () => {
    expect(client).toContain('authorizedBidRpc("place_song_bid_authorized"');
    expect(migration).toContain("bidder_profile_id");
    expect(migration).toContain("song_bid_profile_not_owned");
    expect(migration).toContain("song_bid_insufficient_cash");
    expect(migration).toContain("song_sale_missing_authorized_bid");
    expect(guard).toContain("song_sale_bid_escrow_required");
    expect(songGuard).toContain("v_song.band_id is not null");
    expect(songGuard).toContain("coalesce(v_song.archived,false)");
    expect(client).toContain("result.escrowed");

  });

  it("keeps a rollback-only transactional fraud and economy integration suite", () => {
    expect(harness).toContain("BEGIN;");
    expect(harness).toContain("ROLLBACK;");
    expect(harness).toContain("borrowed_other_profile");
    expect(harness).toContain("fixed_price_settlement_incorrect");
    expect(harness).toContain("auction_buyout_settlement_incorrect");
    expect(harness).toContain("unescrowed_seller_acceptance");
    expect(harness).toContain("legacy_sale_accepted_tampered_price");
  });
});
