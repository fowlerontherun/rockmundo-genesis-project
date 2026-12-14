import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { cancelSongMarketplaceListing } from "@/lib/marketplace/cancelSongMarketplaceListing";
import { settleSongPurchase } from "@/lib/marketplace/settleSongPurchase";

export interface MarketplaceListing {
  id: string;
  song_id: string;
  seller_user_id: string;
  listing_type: 'fixed_price' | 'auction';
  asking_price: number;
  buyout_price: number | null;
  current_bid: number | null;
  has_funded_bid?: boolean;
  current_bidder_user_id: string | null;
  minimum_bid: number | null;
  royalty_percentage: number;
  listing_status: string;
  description: string | null;
  expires_at: string | null;
  seller_band_id: string | null;
  created_at: string;
  updated_at: string;
  songs?: {
    id: string;
    title: string;
    genre: string;
    quality_score: number;
    duration_display: string | null;
    acquisition_source?: string | null;
    ownership_type?: string | null;
  } | null;
  bid_count?: number;
}

export interface MarketplaceBid {
  id: string;
  listing_id: string;
  bidder_user_id: string;
  bid_amount: number;
  bid_status: string;
  created_at: string;
}

export interface MarketplaceTransaction {
  id: string;
  listing_id: string;
  song_id: string;
  buyer_user_id: string;
  seller_user_id: string;
  sale_price: number;
  royalty_percentage: number;
  transaction_status: string;
  completed_at: string | null;
  created_at: string;
}

export const useSongAuctions = (userId?: string) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { profileId } = useActiveProfile();

  // Browse active listings (excludes own)
  const { data: activeListings = [], isLoading: listingsLoading } = useQuery({
    queryKey: ["song-market-browse", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("marketplace_listings")
        .select(`
          *,
          songs (
            id, title, genre, quality_score, duration_display, acquisition_source, ownership_type
          )
        `)
        .eq("listing_status", "active")
        .order("created_at", { ascending: false });

      if (error) throw error;
      // Filter out own listings client-side
      return (data || []).filter((l) =>
        l.seller_user_id !== userId
      ) as unknown as MarketplaceListing[];
    },
    enabled: !!userId,
  });

  // My listings
  const { data: myListings = [], isLoading: myListingsLoading } = useQuery({
    queryKey: ["song-market-my-listings", userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("marketplace_listings")
        .select(`
          *,
          songs (
            id, title, genre, quality_score, duration_display, acquisition_source, ownership_type
          )
        `)
        .eq("seller_user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as unknown as MarketplaceListing[];
    },
    enabled: !!userId,
  });

  // My purchased songs
  const { data: purchasedSongs = [], isLoading: purchasesLoading } = useQuery({
    queryKey: ["song-market-purchases", profileId, userId],
    queryFn: async () => {
      if (!profileId && !userId) return [];
      const { data, error } = await supabase
        .from("songs")
        .select("id, title, genre, quality_score, duration_display, ownership_type, acquisition_source")
        .or(`profile_id.eq.${profileId ?? "00000000-0000-0000-0000-000000000000"},user_id.eq.${userId ?? "00000000-0000-0000-0000-000000000000"}`)
        .eq("ownership_type", "purchased")
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
    enabled: !!(profileId || userId),
  });

  // My sellable songs (owned, draft only, not recorded/rehearsed/in setlist)
  const { data: sellableSongs = [], isLoading: sellableLoading } = useQuery({
    queryKey: ["song-market-sellable", profileId, userId],
    queryFn: async () => {
      if (!profileId && !userId) return [];

      // Get draft songs I own (match either character profile_id or auth user_id)
      const { data: songs, error } = await supabase
        .from("songs")
        .select("id, title, genre, quality_score, duration_display, status, market_listing_id, ownership_type, acquisition_source")
        .or(`profile_id.eq.${profileId ?? "00000000-0000-0000-0000-000000000000"},user_id.eq.${userId ?? "00000000-0000-0000-0000-000000000000"}`)
        .neq("ownership_type", "purchased")
        // The authoritative sale RPC refuses songs assigned to a band.
        .is("band_id", null)
        .eq("status", "draft")
        .neq("archived", true)
        .order("title");

      if (error) throw error;
      if (!songs || songs.length === 0) return [];

      const songIds = songs.map(s => s.id);

      // Exclude songs that are actively listed, in a setlist, or have been rehearsed
      const [activeListingsRes, setlistSongsRes, rehearsedSongsRes] = await Promise.all([
        supabase
          .from("marketplace_listings")
          .select("song_id")
          .eq("seller_user_id", userId!)
          .eq("listing_status", "active"),
        supabase
          .from("setlist_songs")
          .select("song_id")
          .in("song_id", songIds),
        supabase
          .from("band_song_familiarity")
          .select("song_id")
          .in("song_id", songIds)
          .gt("familiarity_minutes", 0),
      ]);

      const excludedIds = new Set([
        ...(activeListingsRes.data || []).map(l => l.song_id),
        ...(setlistSongsRes.data || []).map(s => s.song_id),
        ...(rehearsedSongsRes.data || []).map(r => r.song_id),
      ]);

      return songs.filter(s => !excludedIds.has(s.id));
    },
    enabled: !!(profileId || userId),
  });

  // Bids on a specific listing
  const fetchBids = async (listingId: string): Promise<MarketplaceBid[]> => {
    const { data, error } = await supabase
      .from("marketplace_bids")
      .select("*")
      .eq("listing_id", listingId)
      .order("bid_amount", { ascending: false });

    if (error) throw error;
    return (data || []) as MarketplaceBid[];
  };

  // Create a new listing
  const createListing = useMutation({
    mutationFn: async (params: {
      songId: string;
      listingType: 'fixed_price' | 'auction';
      askingPrice: number;
      buyoutPrice?: number;
      durationDays: number;
      description?: string;
      bandId?: string | null;
    }) => {
      if (!userId || !profileId) throw new Error("Select a character before listing a song");

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + params.durationDays);

      const { data, error } = await supabase
        .from("marketplace_listings")
        .insert({
          song_id: params.songId,
          seller_user_id: userId,
          profile_id: profileId,
          seller_band_id: params.bandId || null,
          listing_type: params.listingType,
          asking_price: params.askingPrice,
          buyout_price: params.buyoutPrice || null,
          minimum_bid: params.listingType === 'auction' ? params.askingPrice : null,
          expires_at: expiresAt.toISOString(),
          description: params.description || null,
          listing_status: 'active',
          royalty_percentage: 0,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["song-market-my-listings"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-browse"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-sellable"] });
      toast({ title: "Song Listed!", description: "Your song is now on the marketplace." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to list", description: error.message, variant: "destructive" });
    },
  });

  // Place a bid using RPC
  const placeBid = useMutation({
    mutationFn: async ({ listingId, bidAmount }: { listingId: string; bidAmount: number }) => {
      if (!userId || !profileId) throw new Error("Choose an active character before bidding");

      // The secured RPC verifies the JWT, active character ownership,
      // listing/song eligibility, available cash and canonical bid minimum.
      // The secured RPC is deployed in the live DB, but the large checked-in
      // generated types may not yet include its post-migration signature.
      const authorizedBidRpc = supabase.rpc as unknown as (
        name: "place_song_bid_authorized",
        args: { p_listing_id: string; p_bidder_profile_id: string; p_bid_amount: number }
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
      const { data, error } = await authorizedBidRpc("place_song_bid_authorized", {
        p_listing_id: listingId,
        p_bidder_profile_id: profileId,
        p_bid_amount: bidAmount,
      });

      if (error) throw error;
      const result = data as { success?: boolean; error?: string; escrowed?: boolean } | null;
      if (result?.success !== true) throw new Error(result?.error ?? "Song bid was not accepted");
      return result;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["song-market-browse"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-my-listings"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["active-profile"] });
      toast({ title: result.escrowed ? "Bid Funded" : "Provisional Bid", description: result.escrowed ? "Your bid is reserved. You will be refunded if outbid, cancelled or expired." : "No cash has been reserved; this bid cannot be accepted." });
    },
    onError: (error: Error) => {
      toast({ title: "Bid Failed", description: error.message, variant: "destructive" });
    },
  });

  // Fixed-price buy-now or auction buyout only. SQL derives canonical price,
  // ownership and active buyer, then rejects changes from the confirmed price.
  const completeSale = useMutation({
    mutationFn: async ({ listingId, salePrice }: { listingId: string; salePrice: number }) => {
      if (!userId) throw new Error("Not authenticated");
      return settleSongPurchase(supabase.rpc as unknown as Parameters<typeof settleSongPurchase>[0], listingId, profileId, userId, salePrice);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["song-market-browse"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-my-listings"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-purchases"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-sellable"] });
      toast({
        title: "Song Purchased!",
        description: `Paid $${result.sale_price?.toLocaleString()}. The song is now in your collection.`,
      });
    },
    onError: (error: Error) => {
      toast({ title: "Purchase Failed", description: error.message, variant: "destructive" });
    },
  });

  // The seller confirms the displayed price; only a matching funded bid can settle.
  const acceptBid = useMutation({
    mutationFn: async ({ listingId, expectedBid }: { listingId: string; expectedBid: number }) => {
      if (!userId || !profileId) throw new Error("Choose an active character before accepting a bid");
      const rpc = supabase.rpc as unknown as (
        name: "accept_funded_song_auction_bid",
        args: { p_listing_id: string; p_actor_profile_id: string; p_expected_bid: number }
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
      const { data, error } = await rpc("accept_funded_song_auction_bid", {
        p_listing_id: listingId, p_actor_profile_id: profileId, p_expected_bid: expectedBid,
      });
      if (error) throw new Error(error.message);
      const result = data as { success?: boolean; seller_payout?: number } | null;
      if (result?.success !== true) throw new Error("Auction sale could not be verified");
      return result;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["song-market-browse"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-my-listings"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-sellable"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-purchases"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["active-profile"] });
      toast({ title: "Auction Sold", description: `Seller payout: ${result.seller_payout?.toLocaleString() ?? "0"}.` });
    },
    onError: (error: Error) => {
      queryClient.invalidateQueries({ queryKey: ["song-market-my-listings"] });
      toast({ title: "Bid acceptance failed", description: error.message, variant: "destructive" });
    },
  });

  // Cancel a listing
  const cancelListing = useMutation({
    mutationFn: cancelSongMarketplaceListing,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["song-market-my-listings"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-browse"] });
      queryClient.invalidateQueries({ queryKey: ["song-market-sellable"] });
      toast({ title: "Listing Cancelled" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to cancel", description: error.message, variant: "destructive" });
    },
  });


  return {
    activeListings,
    myListings,
    purchasedSongs,
    sellableSongs,
    listingsLoading,
    myListingsLoading,
    purchasesLoading,
    sellableLoading,
    fetchBids,
    createListing,
    placeBid,
    completeSale,
    acceptBid,
    cancelListing,
  };
};
