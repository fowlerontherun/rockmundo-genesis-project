# Funded song auction rollout (#4230)

## Rules
- New bids debit only the verified bidding character's spendable cash. A protected one-per-listing escrow row owns the funds until resolution. An identical current bid retry is a no-op.
- An outbid or self-raise releases the previous hold in the same transaction; a rejected bid rolls back the refund and the new debit together.
- The seller accepts the confirmed funded price before expiry; no winner is forced after the deadline. Cancelled or expired auctions refund, as does a buyout (the current bidder can reuse their own hold). The winning acceptance consumes the hold and credits the seller net of the existing 10% fee, without charging again.
- Legacy provisional bids are NOT retroactively charged. They remain visible but cannot be accepted; a new funded bid or a cancellation is required. The DB migration must precede the new UI.
- Foreign keys prevent physical deletion of a listing, winning bid or held character until the hold is released. Soft-deactivated/deleted characters receive refunds to their recorded wallet. A changed owner or corrupted wallet fails closed and must be reconciled by an operator.

## Release gate
1. Apply the migration on an isolated production-shaped staging database. Do not deploy directly to production while tests are unverified.
2. Run the rollback harnesses `supabase/tests/song_auction_escrow_harness.sql`, `supabase/tests/song_marketplace_atomic_authority_harness.sql`, `supabase/tests/song_marketplace_cancel_harness.sql` and `supabase/tests/marketplace_authoritative_sale_4229.sql` with `psql -X -v ON_ERROR_STOP=1 -f <path>`. They need representative fixture accounts.
3. Run the three marketplace contract tests and TypeScript/lint checks.
4. Execute multi-connection staging races: same listing simultaneous bids; one wallet bidding on two listings with insufficient combined funds; outbid versus accept; buyout versus accept; cancel versus accept; expiry versus bid/accept. Assert at most one completed transaction/active hold and exact wallet/fee conservation. A lock/deadlock rejection must be retriable without an extra debit.
5. Exercise buyer and seller browser flows, including refreshed wallet balances, stale confirmations, cancellation, buyout and deadline handling. Confirm the cron job executes and drains expired escrow.
6. Verify actual deployed grants/definitions and reconcile outstanding holds before production rollout. Do not roll back the migration by dropping the escrow table while any funds remain held; use a reviewed forward repair/refund plan.

Current review: production schema and existing function definitions were checked read-only. No production migration or player wallet changes were performed. SQL fixtures and source contracts are committed but not yet executed against staging. Keep the issue open until concurrency/browser/DB verification passes.
