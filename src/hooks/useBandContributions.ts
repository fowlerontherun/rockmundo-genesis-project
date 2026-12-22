import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { BAND_CONTRIBUTION_LIMIT, type BandContributionEvent } from "@/lib/bandContributions";

export function useBandContributions(bandId: string, limit = BAND_CONTRIBUTION_LIMIT) {
  const { userId, profileId, isLoading, error } = useActiveProfile();
  const ready = Boolean(userId && profileId && !error && !isLoading);
  const query = useQuery({
    queryKey: ["band-contributions", bandId, userId, profileId, limit],
    enabled: ready && Boolean(bandId),
    placeholderData: undefined,
    queryFn: async () => {
      if (!userId || !profileId || !ready) throw new Error("Character unavailable");
      // Match the viewer separately from contributors, so the history still
      // includes other bandmates. Keep the membership check in the same read.
      const { data, error } = await supabase
        .from("bands")
        .select(`
          viewer:band_members!band_members_band_id_fkey!inner(profile_id),
          events:band_contribution_events!band_contribution_events_band_id_fkey(
            id, band_id, profile_id, contribution_type, source_entity_type,
            source_entity_id, occurred_at, metadata, created_at,
            profiles:public_player_cards!band_contribution_events_profile_id_fkey(id, username, display_name, avatar_url)
          )
        `)
        .eq("id", bandId)
        .eq("viewer.user_id", userId)
        .eq("viewer.profile_id", profileId)
        .or("member_status.is.null,member_status.eq.active", { referencedTable: "viewer" })
        .or("is_touring_member.is.null,is_touring_member.eq.false", { referencedTable: "viewer" })
        .is("events.voided_at", null)
        .order("occurred_at", { referencedTable: "events", ascending: false })
        .order("created_at", { referencedTable: "events", ascending: false })
        .limit(limit, { referencedTable: "events" })
        .maybeSingle();

      if (error) throw error;
      if (!data?.viewer.some(member => member.profile_id === profileId)) throw new Error("Membership unavailable");
      return data.events as BandContributionEvent[];
    },
  });

  return {
    data: ready ? query.data : undefined,
    isLoading: isLoading || query.isLoading,
    isError: !isLoading && (!ready || query.isError),
    refetch: ready ? query.refetch : undefined,
  };
}
