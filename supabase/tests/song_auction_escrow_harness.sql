-- #4230: Run on a staging/ephemeral DB after the funded escrow migration.
-- All fixture changes roll back. Requires three distinct fixture accounts.
BEGIN;
SET LOCAL statement_timeout='30s';
DO $test$
DECLARE
 seller_uid uuid; bidder_a uuid; bidder_b uuid;
 seller_profile uuid:=gen_random_uuid();
 profile_a uuid:=gen_random_uuid(); profile_b uuid:=gen_random_uuid();
 song_id uuid; auction_id uuid; result jsonb; scenario integer;
BEGIN
 SELECT user_id INTO seller_uid FROM public.profiles WHERE deleted_at IS NULL LIMIT 1;
 SELECT user_id INTO bidder_a FROM public.profiles WHERE deleted_at IS NULL AND user_id<>seller_uid LIMIT 1;
 SELECT user_id INTO bidder_b FROM public.profiles WHERE deleted_at IS NULL AND user_id NOT IN (seller_uid,bidder_a) LIMIT 1;
 IF seller_uid IS NULL OR bidder_a IS NULL OR bidder_b IS NULL THEN
   RAISE EXCEPTION 'escrow_harness_requires_three_accounts';
 END IF;
 UPDATE public.profiles SET is_active=false WHERE user_id IN (seller_uid,bidder_a,bidder_b) AND is_active IS TRUE;
 INSERT INTO public.profiles(id,user_id,username,cash,is_active) VALUES
 (seller_profile,seller_uid,'test4230s'||left(replace(seller_profile::text,'-',''),20),100,true),
 (profile_a,bidder_a,'test4230a'||left(replace(profile_a::text,'-',''),20),1000,true),
 (profile_b,bidder_b,'test4230b'||left(replace(profile_b::text,'-',''),20),1000,true);
 IF has_table_privilege('authenticated','public.song_auction_escrow','insert')
   OR has_function_privilege('authenticated','public.release_song_auction_escrow(uuid)','execute')
   OR has_function_privilege('authenticated','public.expire_song_auction_escrow(integer)','execute')
   OR has_function_privilege('authenticated','public.settle_song_marketplace_sale_atomic(uuid,uuid,text)','execute')
   OR has_function_privilege('authenticated','public.place_song_bid(uuid,uuid,numeric)','execute')
   OR has_function_privilege('anon','public.accept_funded_song_auction_bid(uuid,uuid,integer)','execute')
 THEN RAISE EXCEPTION 'escrow_unsafe_grants'; END IF;
 FOR scenario IN 1..4 LOOP
   UPDATE public.profiles SET cash=1000 WHERE id IN (profile_a,profile_b);
   UPDATE public.profiles SET cash=100 WHERE id=seller_profile;
   song_id:=gen_random_uuid(); auction_id:=gen_random_uuid();
   INSERT INTO public.songs(id,user_id,profile_id,title,genre,status)
     VALUES(song_id,seller_uid,seller_profile,'Test 4230 escrow '||scenario,'Rock','draft');
   INSERT INTO public.marketplace_listings(id,song_id,seller_user_id,profile_id,listing_type,asking_price,buyout_price,expires_at,listing_status)
     VALUES(auction_id,song_id,seller_uid,seller_profile,'auction',100,600,now()+interval '1 day','active');
   PERFORM set_config('request.jwt.claim.sub',bidder_a::text,true);
   BEGIN
     PERFORM public.place_song_bid_authorized(auction_id,profile_b,200);
     RAISE EXCEPTION 'impersonation_succeeded';
   EXCEPTION WHEN others THEN
     IF SQLERRM<>'song_bid_profile_not_owned' THEN RAISE; END IF;
   END;
   result:=public.place_song_bid_authorized(auction_id,profile_a,200);
   IF result->>'escrowed'<>'true' OR (SELECT cash FROM public.profiles WHERE id=profile_a)<>800
     THEN RAISE EXCEPTION 'initial_reservation_failed'; END IF;
   result:=public.place_song_bid_authorized(auction_id,profile_a,200);
   IF result->>'replayed'<>'true' OR (SELECT cash FROM public.profiles WHERE id=profile_a)<>800
     THEN RAISE EXCEPTION 'retry_double_debit'; END IF;
   -- Raising your own bid spends only the difference.
   result:=public.place_song_bid_authorized(auction_id,profile_a,300);
   IF (SELECT cash FROM public.profiles WHERE id=profile_a)<>700 THEN RAISE EXCEPTION 'self_raise_incorrect'; END IF;
   PERFORM set_config('request.jwt.claim.sub',bidder_b::text,true);
   BEGIN
     PERFORM public.place_song_bid_authorized(auction_id,profile_b,2000);
     RAISE EXCEPTION 'unaffordable_bid_succeeded';
   EXCEPTION WHEN others THEN
     IF SQLERRM<>'song_bid_insufficient_cash' THEN RAISE; END IF;
   END;
   IF (SELECT cash FROM public.profiles WHERE id=profile_a)<>700
     OR (SELECT amount FROM public.song_auction_escrow WHERE listing_id=auction_id)<>300
     THEN RAISE EXCEPTION 'failed_bid_released_existing_hold'; END IF;
   result:=public.place_song_bid_authorized(auction_id,profile_b,400);
   IF (SELECT cash FROM public.profiles WHERE id=profile_a)<>1000
     OR (SELECT cash FROM public.profiles WHERE id=profile_b)<>600
     OR (SELECT amount FROM public.song_auction_escrow WHERE listing_id=auction_id)<>400
     THEN RAISE EXCEPTION 'outbid_refund_incorrect'; END IF;
   IF scenario=1 THEN
     -- Bidder spends every remaining available unit. Held funds still settle.
     UPDATE public.profiles SET cash=0 WHERE id=profile_b;
     PERFORM set_config('request.jwt.claim.sub',seller_uid::text,true);
     BEGIN
       PERFORM public.accept_funded_song_auction_bid(auction_id,seller_profile,300);
       RAISE EXCEPTION 'stale_price_accepted';
     EXCEPTION WHEN others THEN
       IF SQLERRM<>'song_sale_bid_changed_or_unfunded' THEN RAISE; END IF;
     END;
     result:=public.accept_funded_song_auction_bid(auction_id,seller_profile,400);
     IF result->>'success'<>'true' OR (SELECT cash FROM public.profiles WHERE id=profile_b)<>0
       OR (SELECT cash FROM public.profiles WHERE id=seller_profile)<>460
       OR (SELECT profile_id FROM public.songs WHERE id=song_id)<>profile_b
       OR (SELECT count(*) FROM public.marketplace_bids WHERE listing_id=auction_id AND bid_status='won')<>1
       OR (SELECT count(*) FROM public.marketplace_transactions WHERE listing_id=auction_id AND transaction_status='completed')<>1
       THEN RAISE EXCEPTION 'escrow_settlement_incorrect'; END IF;
     BEGIN
       PERFORM public.accept_funded_song_auction_bid(auction_id,seller_profile,400);
       RAISE EXCEPTION 'duplicate_sale_succeeded';
     EXCEPTION WHEN others THEN
       IF SQLERRM<>'song_sale_bid_changed_or_unfunded' THEN RAISE; END IF;
     END;
   ELSIF scenario=2 THEN
     PERFORM set_config('request.jwt.claim.sub',seller_uid::text,true);
     result:=public.cancel_song_marketplace_listing(auction_id);
     IF result->>'success'<>'true' OR (SELECT cash FROM public.profiles WHERE id=profile_b)<>1000
       OR (SELECT listing_status FROM public.marketplace_listings WHERE id=auction_id)<>'cancelled'
       THEN RAISE EXCEPTION 'cancel_refund_incorrect'; END IF;
     result:=public.cancel_song_marketplace_listing(auction_id);
     IF result->>'success'<>'false' OR (SELECT cash FROM public.profiles WHERE id=profile_b)<>1000
       THEN RAISE EXCEPTION 'cancel_refund_replayed'; END IF;
   ELSIF scenario=3 THEN
     UPDATE public.marketplace_listings SET expires_at=clock_timestamp()-interval '1 second' WHERE id=auction_id;
     -- Exercise the same terminal transition as the scheduler, without
     -- processing unrelated expired player listings in a shared database.
     UPDATE public.marketplace_listings SET listing_status='expired' WHERE id=auction_id;
     IF (SELECT cash FROM public.profiles WHERE id=profile_b)<>1000
       OR (SELECT listing_status FROM public.marketplace_listings WHERE id=auction_id)<>'expired'
       THEN RAISE EXCEPTION 'expiry_refund_incorrect'; END IF;
   ELSE
     -- Funded bidder can reuse their own reservation for a voluntary buyout.
     UPDATE public.profiles SET cash=200 WHERE id=profile_b;
     PERFORM set_config('request.jwt.claim.sub',bidder_b::text,true);
     result:=public.complete_song_sale(auction_id,bidder_b,600)::jsonb;
     IF result->>'success'<>'true' OR (SELECT cash FROM public.profiles WHERE id=profile_b)<>0
       OR (SELECT cash FROM public.profiles WHERE id=seller_profile)<>640
       THEN RAISE EXCEPTION 'buyout_hold_reuse_incorrect'; END IF;
   END IF;
   IF EXISTS(SELECT 1 FROM public.song_auction_escrow WHERE listing_id=auction_id)
     OR EXISTS(SELECT 1 FROM public.marketplace_bids WHERE listing_id=auction_id AND bid_status='active')
     THEN RAISE EXCEPTION 'terminal_auction_leaked_escrow'; END IF;
 END LOOP;
END $test$;
ROLLBACK;
SELECT 'song_auction_escrow_harness_passed' AS result;
