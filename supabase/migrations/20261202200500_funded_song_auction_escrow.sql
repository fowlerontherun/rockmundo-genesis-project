-- #4230: funded song auctions. No historical bid is retroactively charged.
-- A single private hold per listing is the source of truth; the public flag
-- is presentation only. Existing provisional bids cannot be accepted.
ALTER TABLE public.marketplace_listings ADD COLUMN IF NOT EXISTS has_funded_bid boolean NOT NULL DEFAULT false;
CREATE TABLE public.song_auction_escrow (
  listing_id uuid PRIMARY KEY REFERENCES public.marketplace_listings(id) ON DELETE RESTRICT,
  bid_id uuid NOT NULL UNIQUE REFERENCES public.marketplace_bids(id) ON DELETE RESTRICT,
  bidder_user_id uuid NOT NULL,
  bidder_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount integer NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.song_auction_escrow ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.song_auction_escrow FROM PUBLIC, anon, authenticated, service_role;
REVOKE UPDATE, DELETE ON public.marketplace_bids FROM PUBLIC, anon, authenticated;
-- Internal helper: callers must already hold the listing lock.
CREATE FUNCTION public.release_song_auction_escrow(p_listing_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_hold public.song_auction_escrow%rowtype;
BEGIN
  DELETE FROM public.song_auction_escrow WHERE listing_id=p_listing_id RETURNING * INTO v_hold;
  IF NOT FOUND THEN RETURN; END IF;
  -- Refund the recorded character even if no longer active. A missing or
  -- reassigned profile fails closed rather than silently destroying money.
  UPDATE public.profiles SET cash=cash+v_hold.amount
   WHERE id=v_hold.bidder_profile_id AND user_id=v_hold.bidder_user_id AND cash IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'song_escrow_refund_profile_missing'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.release_song_auction_escrow(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Protect bid state even from an admin using the ordinary browser role.
-- Every terminal transition releases a remaining hold (acceptance consumes it first).
CREATE FUNCTION public.guard_song_auction_escrow_state()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF CURRENT_USER NOT IN ('postgres','service_role') AND
       (NEW.has_funded_bid OR NEW.current_bid IS NOT NULL OR NEW.current_bidder_user_id IS NOT NULL)
    THEN RAISE EXCEPTION 'song_auction_bid_state_server_only' USING ERRCODE='42501'; END IF;
    RETURN NEW;
  END IF;
  IF CURRENT_USER NOT IN ('postgres','service_role') AND
     (NEW.has_funded_bid IS DISTINCT FROM OLD.has_funded_bid OR
      NEW.current_bid IS DISTINCT FROM OLD.current_bid OR
      NEW.current_bidder_user_id IS DISTINCT FROM OLD.current_bidder_user_id OR
      (OLD.has_funded_bid AND NEW IS DISTINCT FROM OLD))
  THEN RAISE EXCEPTION 'song_auction_bid_state_server_only' USING ERRCODE='42501'; END IF;
  IF OLD.listing_status='active' AND NEW.listing_status IN ('sold','cancelled','expired') THEN
    PERFORM public.release_song_auction_escrow(OLD.id);
    NEW.has_funded_bid:=false;
    IF NEW.listing_status IN ('cancelled','expired') THEN
      UPDATE public.marketplace_bids SET bid_status='lost'
        WHERE listing_id=OLD.id AND bid_status IN ('active','outbid');
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_song_auction_escrow_state() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_song_auction_escrow_state BEFORE INSERT OR UPDATE ON public.marketplace_listings
FOR EACH ROW EXECUTE FUNCTION public.guard_song_auction_escrow_state();

CREATE OR REPLACE FUNCTION public.place_song_bid_authorized(p_listing_id uuid, p_bidder_profile_id uuid, p_bid_amount integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_listing public.marketplace_listings%rowtype;
  v_account uuid := auth.uid();
  v_minimum bigint;
  v_cash bigint;
  v_song_owner uuid;
  v_hold public.song_auction_escrow%rowtype;
  v_bid_id uuid;
begin
  if v_account is null or p_listing_id is null or p_bidder_profile_id is null then
    raise exception 'song_bid_auth_required' using errcode='42501';
  end if;
  select * into v_listing from public.marketplace_listings
   where id=p_listing_id for update;
  if not found or v_listing.listing_status <> 'active'
    or v_listing.listing_type <> 'auction'
    or v_listing.expires_at is null or v_listing.expires_at<=clock_timestamp()
    or v_listing.seller_user_id=v_account
  then raise exception 'song_bid_listing_unavailable'; end if;
  if exists (select 1 from public.marketplace_transactions
      where listing_id=p_listing_id and transaction_status='completed')
  then raise exception 'song_bid_listing_unavailable'; end if;
  select user_id into v_song_owner from public.songs
   where id=v_listing.song_id and is_purchased=false
     and band_id is null and coalesce(archived,false)=false
     and status='draft' for share;
  if v_song_owner is distinct from v_listing.seller_user_id then
    raise exception 'song_bid_owner_mismatch'; end if;

  -- Authenticate the exact character before considering a replay or refund.
  if not exists (select 1 from public.profiles where id=p_bidder_profile_id
    and user_id=v_account and is_active is true and died_at is null and deleted_at is null)
  then raise exception 'song_bid_profile_not_owned' using errcode='42501'; end if;
  if v_listing.profile_id is not null and not exists (
    select 1 from public.songs s join public.profiles p on p.id=v_listing.profile_id
     where s.id=v_listing.song_id and p.user_id=v_listing.seller_user_id
       and (s.profile_id is null or s.profile_id=p.id)
  ) then raise exception 'song_bid_owner_mismatch'; end if;

  select * into v_hold from public.song_auction_escrow where listing_id=p_listing_id;
  if v_hold.bidder_profile_id=p_bidder_profile_id and v_hold.bidder_user_id=v_account
     and v_hold.amount=p_bid_amount and v_listing.current_bid=p_bid_amount
     and v_listing.current_bidder_user_id=v_account
  then return jsonb_build_object('success',true,'bid_amount',p_bid_amount,'escrowed',true,'replayed',true); end if;

  if v_listing.current_bid is null then
    v_minimum:=greatest(coalesce(v_listing.minimum_bid,v_listing.asking_price),1);
  else
    v_minimum:=v_listing.current_bid::bigint + greatest(100,ceil(v_listing.current_bid*0.05)::bigint);
  end if;
  if p_bid_amount is null or p_bid_amount < v_minimum or p_bid_amount<=0 then
    raise exception 'song_bid_below_minimum';
  end if;
  -- All wallet participants are locked in UUID order, including the outbid player.
  perform 1 from public.profiles
   where id in (p_bidder_profile_id,v_hold.bidder_profile_id)
   order by id for update;
  if v_listing.expires_at<=clock_timestamp() then raise exception 'song_bid_listing_unavailable'; end if;
  perform public.release_song_auction_escrow(p_listing_id);
  select cash into v_cash from public.profiles
   where id=p_bidder_profile_id and user_id=v_account
     and is_active is true and died_at is null and deleted_at is null
   for update;
  if not found then raise exception 'song_bid_profile_not_owned' using errcode='42501'; end if;
  if v_cash is null or v_cash < p_bid_amount then raise exception 'song_bid_insufficient_cash'; end if;
  update public.profiles set cash=cash-p_bid_amount
    where id=p_bidder_profile_id and user_id=v_account and cash>=p_bid_amount;
  if not found then raise exception 'song_bid_insufficient_cash'; end if;

  update public.marketplace_bids set bid_status='outbid'
   where listing_id=p_listing_id and bid_status='active';
  insert into public.marketplace_bids
    (listing_id,bidder_user_id,bidder_profile_id,bid_amount,bid_status)
  values (p_listing_id,v_account,p_bidder_profile_id,p_bid_amount,'active') returning id into v_bid_id;
  insert into public.song_auction_escrow(listing_id,bid_id,bidder_user_id,bidder_profile_id,amount)
    values(p_listing_id,v_bid_id,v_account,p_bidder_profile_id,p_bid_amount);
  update public.marketplace_listings
   set current_bid=p_bid_amount,current_bidder_user_id=v_account,has_funded_bid=true,updated_at=now(),
       expires_at=case when expires_at is not null
                        and expires_at < now()+interval '5 minutes'
                       then expires_at+interval '5 minutes' else expires_at end
   where id=p_listing_id;
  return jsonb_build_object('success',true,'bid_amount',p_bid_amount,'escrowed',true);
end
$function$
;


CREATE OR REPLACE FUNCTION public.settle_song_marketplace_sale_atomic(p_listing_id uuid, p_actor_profile_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_account uuid:=auth.uid();
  v_actor public.profiles%rowtype;
  v_listing public.marketplace_listings%rowtype;
  v_song public.songs%rowtype;
  v_bid public.marketplace_bids%rowtype;
  v_buyer_profile_id uuid;
  v_buyer_account_id uuid;
  v_seller_profile_id uuid;
  v_price integer;
  v_fee integer;
  v_payout integer;
  v_transaction_id uuid;
  v_balance bigint;
  v_hold public.song_auction_escrow%rowtype;
begin
  if v_account is null or p_listing_id is null or p_actor_profile_id is null
     or p_action not in ('buy','accept_bid') or p_action is null
  then raise exception 'song_sale_auth_required' using errcode='42501'; end if;

  -- Serialise all contenders to the same listing before checking winner,
  -- song ownership, transaction existence, and transferring any funds.
  select * into v_listing from public.marketplace_listings
   where id=p_listing_id for update;
  if not found or v_listing.listing_status<>'active' then
    raise exception 'song_sale_listing_unavailable'; end if;
  if exists (select 1 from public.marketplace_transactions
             where listing_id=p_listing_id and transaction_status='completed') then
    raise exception 'song_sale_already_settled'; end if;

  select * into v_actor from public.profiles
   where id=p_actor_profile_id and user_id=v_account
     and is_active is true and died_at is null and deleted_at is null;
  if not found then raise exception 'song_sale_actor_not_owned' using errcode='42501'; end if;

  select * into v_song from public.songs where id=v_listing.song_id for update;
  if not found or v_song.user_id<>v_listing.seller_user_id
     or v_song.is_purchased is true
     or coalesce(v_song.archived,false)
     or v_song.band_id is not null
     or v_song.status<>'draft'
  then raise exception 'song_sale_seller_does_not_own_draft'; end if;
  -- Private songwriter listings cannot sell a band's repertoire.
  -- Match any explicit selling character to the song's recorded owner.
  if v_listing.profile_id is not null and v_song.profile_id is not null
     and v_listing.profile_id<>v_song.profile_id then
    raise exception 'song_sale_seller_profile_mismatch'; end if;
  if v_listing.profile_id is not null and not exists(
     select 1 from public.profiles
     where id=v_listing.profile_id and user_id=v_listing.seller_user_id
  ) then raise exception 'song_sale_listing_profile_not_owned'; end if;
  if v_listing.expires_at is not null and v_listing.expires_at<=clock_timestamp() then
    raise exception 'song_sale_listing_expired'; end if;

  select * into v_hold from public.song_auction_escrow where listing_id=p_listing_id;
  if p_action='buy' then
    if v_account=v_listing.seller_user_id then
      raise exception 'song_sale_self_purchase'; end if;
    if v_listing.listing_type='fixed_price' then
      v_price:=v_listing.asking_price;
    elsif v_listing.listing_type='auction' then
      v_price:=v_listing.buyout_price;
    else raise exception 'song_sale_invalid_listing_type'; end if;
    v_buyer_profile_id:=p_actor_profile_id;
    v_buyer_account_id:=v_account;
  else
    if v_account<>v_listing.seller_user_id
       or v_listing.listing_type<>'auction' then
      raise exception 'song_sale_only_seller_accepts_bid' using errcode='42501';
    end if;
    select * into v_bid from public.marketplace_bids
     where listing_id=p_listing_id and bid_status='active'
       and bidder_user_id=v_listing.current_bidder_user_id
       and bid_amount=v_listing.current_bid
     for update;
    if not found or v_bid.bidder_profile_id is null
       or v_hold.bid_id is distinct from v_bid.id
       or v_hold.amount is distinct from v_bid.bid_amount
       or v_hold.bidder_profile_id is distinct from v_bid.bidder_profile_id
       or v_hold.bidder_user_id is distinct from v_bid.bidder_user_id
    then raise exception 'song_sale_bid_escrow_required'; end if;
    v_price:=v_bid.bid_amount;
    v_buyer_profile_id:=v_bid.bidder_profile_id;
    v_buyer_account_id:=v_bid.bidder_user_id;
  end if;

  if v_price is null or v_price<=0 then
    raise exception 'song_sale_invalid_canonical_price'; end if;
  if v_buyer_account_id=v_listing.seller_user_id then
    raise exception 'song_sale_self_purchase'; end if;

  -- The seller receives payment on precisely one active character, selected
  -- deterministically, preferring the original listing's owner character.
  select id into v_seller_profile_id from public.profiles
   where user_id=v_listing.seller_user_id and is_active is true
     and died_at is null and deleted_at is null
     and (coalesce(v_listing.profile_id,v_song.profile_id) is null
          or id=coalesce(v_listing.profile_id,v_song.profile_id))
   order by id limit 1;
  if v_seller_profile_id is null then raise exception 'song_sale_seller_profile_missing'; end if;

  -- Same listing -> song -> ordered wallets lock order as bidding.
  perform 1 from public.profiles
    where id in (v_buyer_profile_id,v_seller_profile_id,v_hold.bidder_profile_id,p_actor_profile_id)
    order by id for update;
  if not exists (select 1 from public.profiles where id=p_actor_profile_id
      and user_id=v_account and is_active is true and died_at is null and deleted_at is null)
  then raise exception 'song_sale_actor_not_owned' using errcode='42501'; end if;
  if v_listing.expires_at is not null and v_listing.expires_at<=clock_timestamp()
  then raise exception 'song_sale_listing_expired'; end if;
  if p_action='buy' then
    perform public.release_song_auction_escrow(p_listing_id);
  end if;
  -- Lock and check the recorded buyer character. No account-wide UPDATE!
  select cash into v_balance from public.profiles
   where id=v_buyer_profile_id and user_id=v_buyer_account_id
     and is_active is true and died_at is null and deleted_at is null
   for update;
  if not found then
    raise exception 'song_sale_buyer_profile_unavailable'; end if;
  if p_action='buy' and (v_balance is null or v_balance < v_price) then
    raise exception 'song_sale_insufficient_cash'; end if;

  v_fee:=round(v_price*0.10)::integer;
  v_payout:=v_price-v_fee;

  if p_action='accept_bid' then
    -- Consume the already-debited hold; do not charge the buyer twice.
    delete from public.song_auction_escrow where listing_id=p_listing_id and bid_id=v_bid.id;
    if not found then raise exception 'song_sale_bid_escrow_required'; end if;
  else
    update public.profiles set cash=cash-v_price
     where id=v_buyer_profile_id and cash>=v_price;
    if not found then raise exception 'song_sale_insufficient_cash'; end if;
  end if;
  update public.profiles set cash=cash+v_payout
   where id=v_seller_profile_id and user_id=v_listing.seller_user_id
     and is_active is true and died_at is null and deleted_at is null and cash is not null;
  if not found then raise exception 'song_sale_seller_profile_missing'; end if;

  update public.songs set user_id=v_buyer_account_id,profile_id=v_buyer_profile_id,
    band_id=null,ownership_type='purchased',is_purchased=true,
    purchased_from_user_id=v_listing.seller_user_id,purchased_at=now(),
    original_writer_id=coalesce(original_writer_id,v_listing.seller_user_id),
    market_listing_id=p_listing_id
   where id=v_song.id;
  update public.marketplace_listings set listing_status='sold',updated_at=now()
   where id=p_listing_id;

  insert into public.marketplace_transactions
    (listing_id,song_id,buyer_user_id,seller_user_id,sale_price,
     royalty_percentage,transaction_status,completed_at)
  values (p_listing_id,v_song.id,v_buyer_account_id,v_listing.seller_user_id,
          v_price,v_listing.royalty_percentage,'completed',now())
  returning id into v_transaction_id;

  update public.marketplace_bids set
    bid_status=case when p_action='accept_bid' and id=v_bid.id
                    then 'won' else 'lost' end
   where listing_id=p_listing_id and bid_status in ('active','outbid');

  return jsonb_build_object('success',true,'transaction_id',v_transaction_id,
    'sale_price',v_price,'marketplace_fee',v_fee,'seller_payout',v_payout);
end
$function$
;

CREATE OR REPLACE FUNCTION public.complete_song_sale(
  p_listing_id uuid,
  p_buyer_user_id uuid,
  p_sale_price numeric
) RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=''
AS $fn$
DECLARE
  v_actor uuid := auth.uid();
  v_buyer_profile_id uuid;
  v_seller_profile_id uuid;
  v_listing public.marketplace_listings%ROWTYPE;
  v_song public.songs%ROWTYPE;
  v_price integer;
  v_fee integer;
  v_payout integer;
  v_buyer_cash bigint;
  v_tx uuid;
  v_count integer;
  v_hold public.song_auction_escrow%rowtype;
BEGIN
  IF v_actor IS NULL THEN
    RETURN json_build_object('success',false,'error','Authentication required');
  END IF;
  -- Preserve the legacy RPC signature for old clients, but never interpret
  -- its supplied user ID as authority for charging another player.
  IF p_buyer_user_id IS DISTINCT FROM v_actor THEN
    RETURN json_build_object('success',false,'error','Buyer identity mismatch');
  END IF;
  IF p_listing_id IS NULL OR p_sale_price IS NULL OR
     p_sale_price <= 0 OR p_sale_price <> trunc(p_sale_price) THEN
    RETURN json_build_object('success',false,'error','Invalid sale price');
  END IF;

  -- Listing row is the single transaction claim / serialization point.
  SELECT * INTO v_listing FROM public.marketplace_listings
  WHERE id=p_listing_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success',false,'error','Listing not found');
  END IF;
  IF v_listing.listing_status <> 'active' THEN
    RETURN json_build_object('success',false,'error','Listing is no longer active');
  END IF;
  IF v_listing.expires_at IS NOT NULL AND v_listing.expires_at<=clock_timestamp() THEN
    RETURN json_build_object('success',false,'error','Listing has expired');
  END IF;
  IF v_listing.seller_user_id=v_actor THEN
    RETURN json_build_object('success',false,'error','Cannot buy your own song');
  END IF;

  IF v_listing.listing_type='fixed_price' THEN
    v_price:=v_listing.asking_price;
  ELSIF v_listing.listing_type='auction'
        AND v_listing.buyout_price IS NOT NULL THEN
    -- A voluntary buyout is a purchase by the authenticated buyer.
    -- Seller acceptance is a separate funded-bid RPC, never a buyout.
    v_price:=v_listing.buyout_price;
  ELSE
    RETURN json_build_object('success',false,'error',
      'Auction winning-bid settlement requires verified bidder escrow');
  END IF;
  IF v_price IS NULL OR v_price<=0 OR p_sale_price<>v_price THEN
    RETURN json_build_object('success',false,'error','Price does not match the listing');
  END IF;

  SELECT * INTO v_song FROM public.songs
  WHERE id=v_listing.song_id FOR UPDATE;
  IF NOT FOUND OR v_song.user_id IS DISTINCT FROM v_listing.seller_user_id
    OR coalesce(v_song.is_purchased,false)
    OR coalesce(v_song.archived,false) OR v_song.status<>'draft' THEN
    RETURN json_build_object('success',false,'error',
      'Seller no longer owns an eligible original song');
  END IF;
  IF v_song.band_id IS NOT NULL THEN
    RETURN json_build_object('success',false,'error','Band-owned songs cannot be sold privately');
  END IF;

  -- Never credit ALL of an account's characters. A listing's explicit
  -- character is preferred; a legacy listing can use song.profile_id, or
  -- unambiguously the seller's only profile. Ambiguity fails closed.
  v_seller_profile_id:=coalesce(v_listing.profile_id,v_song.profile_id);
  IF v_listing.profile_id IS NOT NULL AND v_song.profile_id IS NOT NULL
    AND v_listing.profile_id<>v_song.profile_id THEN
    RETURN json_build_object('success',false,'error','Seller character mismatch');
  END IF;
  IF v_seller_profile_id IS NULL THEN
    SELECT count(*),(array_agg(id ORDER BY id))[1] INTO v_count,v_seller_profile_id
    FROM public.profiles WHERE user_id=v_listing.seller_user_id
      AND deleted_at IS NULL;
    IF v_count<>1 THEN
      RETURN json_build_object('success',false,'error',
        'Seller character attribution required');
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles
    WHERE id=v_seller_profile_id AND user_id=v_listing.seller_user_id
      AND deleted_at IS NULL) THEN
    RETURN json_build_object('success',false,'error','Seller profile owner mismatch');
  END IF;

  v_buyer_profile_id:=public.current_active_player_profile_id();
  IF v_buyer_profile_id IS NULL THEN
    RETURN json_build_object('success',false,'error','Active buyer character required');
  END IF;

  -- Include the current funded bidder in the deterministic wallet lock order.
  SELECT * INTO v_hold FROM public.song_auction_escrow WHERE listing_id=p_listing_id;
  PERFORM 1 FROM public.profiles WHERE id IN (v_buyer_profile_id,v_seller_profile_id,v_hold.bidder_profile_id)
    ORDER BY id FOR UPDATE;
  SELECT cash INTO v_buyer_cash FROM public.profiles
  WHERE id=v_buyer_profile_id AND user_id=v_actor
    AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_buyer_cash IS NULL OR
    v_buyer_cash + CASE WHEN v_hold.bidder_profile_id=v_buyer_profile_id THEN v_hold.amount ELSE 0 END < v_price THEN
    RETURN json_build_object('success',false,'error','Insufficient funds');
  END IF;
  PERFORM 1 FROM public.profiles WHERE id=v_seller_profile_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success',false,'error','Seller no longer exists');
  END IF;

  IF v_listing.expires_at IS NOT NULL AND v_listing.expires_at<=clock_timestamp() THEN
    RETURN json_build_object('success',false,'error','Listing has expired');
  END IF;
  -- All validation precedes releasing the hold. Later failures raise and roll back.
  PERFORM public.release_song_auction_escrow(p_listing_id);
  v_fee:=round(v_price*0.10);
  v_payout:=v_price-v_fee;

  -- The prior cancellation-guard trigger forbids modifying a listing once
  -- a completed transaction exists. Move active -> sold BEFORE writing that
  -- transaction; both changes still roll back together on any failure.
  UPDATE public.marketplace_listings SET listing_status='sold',updated_at=now()
  WHERE id=v_listing.id AND listing_status='active';
  IF NOT FOUND THEN RAISE EXCEPTION 'MARKETPLACE_LISTING_CHANGED'; END IF;

  -- Unique completed transaction claim and all economy writes commit
  -- together, or the entire SQL call rolls back on any error.
  INSERT INTO public.marketplace_transactions(
    listing_id,song_id,buyer_user_id,seller_user_id,
    sale_price,royalty_percentage,transaction_status,completed_at
  ) VALUES (
    v_listing.id,v_song.id,v_actor,v_listing.seller_user_id,
    v_price,v_listing.royalty_percentage,'completed',now()
  ) RETURNING id INTO v_tx;

  UPDATE public.profiles SET cash=cash-v_price
  WHERE id=v_buyer_profile_id AND user_id=v_actor AND cash>=v_price;
  IF NOT FOUND THEN RAISE EXCEPTION 'MARKETPLACE_FUNDS_CHANGED'; END IF;
  UPDATE public.profiles SET cash=cash+v_payout
  WHERE id=v_seller_profile_id AND user_id=v_listing.seller_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'MARKETPLACE_SELLER_CHANGED'; END IF;

  UPDATE public.songs SET
    user_id=v_actor,profile_id=v_buyer_profile_id,band_id=NULL,
    ownership_type='purchased',is_purchased=true,
    purchased_from_user_id=v_listing.seller_user_id,purchased_at=now(),
    original_writer_id=coalesce(original_writer_id,v_listing.seller_user_id),
    market_listing_id=v_listing.id
  WHERE id=v_song.id AND user_id=v_listing.seller_user_id
    AND is_purchased=false;
  IF NOT FOUND THEN RAISE EXCEPTION 'MARKETPLACE_SONG_CHANGED'; END IF;

  UPDATE public.marketplace_bids SET bid_status='lost'
  WHERE listing_id=v_listing.id AND bid_status IN ('active','outbid');

  RETURN json_build_object('success',true,'transaction_id',v_tx,
    'sale_price',v_price,'marketplace_fee',v_fee,
    'seller_payout',v_payout,'buyer_profile_id',v_buyer_profile_id);
END;
$fn$;


CREATE OR REPLACE FUNCTION public.cancel_song_marketplace_listing(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $cancel$
DECLARE
  v_listing public.marketplace_listings%ROWTYPE;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO v_listing
  FROM public.marketplace_listings
  WHERE id = p_listing_id
  FOR UPDATE;

  -- Do not leak another seller's listing details.
  IF NOT FOUND OR v_listing.seller_user_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Listing not found or not owned by you');
  END IF;

  IF v_listing.listing_status <> 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Listing is no longer active');
  END IF;

  IF v_listing.expires_at IS NOT NULL AND v_listing.expires_at <= now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Listing has expired');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.marketplace_transactions AS t
    WHERE t.listing_id = p_listing_id AND t.transaction_status = 'completed'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Listing already has a completed sale');
  END IF;

  -- Existing provisional offers are never charged. Cancellation releases
  -- any genuine hold through the terminal-state trigger in this transaction.

  UPDATE public.marketplace_listings
  SET listing_status = 'cancelled', updated_at = now()
  WHERE id = p_listing_id AND listing_status = 'active';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Listing changed before cancellation');
  END IF;

  RETURN jsonb_build_object('success', true, 'listing_id', p_listing_id);
END;
$cancel$;


-- The obsolete bidder-ID RPC must not bypass funded bidding, even via a worker.
REVOKE ALL ON FUNCTION public.place_song_bid(uuid,uuid,numeric) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.place_song_bid_authorized(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.place_song_bid_authorized(uuid,uuid,integer) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.settle_song_marketplace_sale_atomic(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_song_marketplace_sale_atomic(uuid,uuid,text) TO service_role;
REVOKE ALL ON FUNCTION public.complete_song_sale(uuid,uuid,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.complete_song_sale(uuid,uuid,numeric) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.cancel_song_marketplace_listing(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_song_marketplace_listing(uuid) TO authenticated;

-- Seller confirms the exact displayed bid; never accept a newer bid by accident.
CREATE FUNCTION public.accept_funded_song_auction_bid(p_listing_id uuid,p_actor_profile_id uuid,p_expected_bid integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_listing public.marketplace_listings%rowtype;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'song_sale_auth_required' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_listing FROM public.marketplace_listings WHERE id=p_listing_id FOR UPDATE;
  IF NOT FOUND OR v_listing.seller_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'song_sale_only_seller_accepts_bid' USING ERRCODE='42501';
  END IF;
  IF NOT v_listing.has_funded_bid OR p_expected_bid IS NULL OR v_listing.current_bid IS DISTINCT FROM p_expected_bid
  THEN RAISE EXCEPTION 'song_sale_bid_changed_or_unfunded'; END IF;
  RETURN public.settle_song_marketplace_sale_atomic(p_listing_id,p_actor_profile_id,'accept_bid');
END $$;
REVOKE ALL ON FUNCTION public.accept_funded_song_auction_bid(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.accept_funded_song_auction_bid(uuid,uuid,integer) TO authenticated;

-- Product rule: auctions require seller acceptance before the advertised end.
-- Unaccepted offers expire and refund, without forcing an ineligible sale.
CREATE FUNCTION public.expire_song_auction_escrow(p_limit integer DEFAULT 100)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid; v_count integer:=0;
BEGIN
  FOR v_id IN SELECT id FROM public.marketplace_listings
     WHERE listing_type='auction' AND listing_status='active' AND expires_at<=clock_timestamp()
       AND NOT EXISTS (SELECT 1 FROM public.marketplace_transactions t WHERE t.listing_id=marketplace_listings.id AND t.transaction_status='completed')
     ORDER BY expires_at,id LIMIT greatest(1,least(coalesce(p_limit,100),500)) FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      UPDATE public.marketplace_listings SET listing_status='expired',updated_at=now() WHERE id=v_id;
      v_count:=v_count+1;
    EXCEPTION WHEN OTHERS THEN
      -- One damaged legacy record must not strand every other auction. Logs
      -- preserve the retryable exception without swallowing its transaction.
      RAISE WARNING 'Song auction expiry failed for %: %',v_id,SQLERRM;
    END;
  END LOOP;
  RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.expire_song_auction_escrow(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_song_auction_escrow(integer) TO service_role;
SELECT cron.schedule('rockmundo_song_auction_expiry','* * * * *','select public.expire_song_auction_escrow(100);');
