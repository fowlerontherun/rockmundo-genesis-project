import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { eligibleCompanionBands, type CompanionGig, type CompanionGigOutcome, type CompanionMembership } from "./mobileBandSnapshot";

/** Read-only band snapshot. Every query is scoped to the active character's membership. */
export function useMobileBandSnapshot() {
  const { profileId, isLoading: isProfileLoading, error: profileError } = useActiveProfile();
  const [preferredBandId, setPreferredBandId] = useState<string | null>(null);

  const membership = useQuery({
    queryKey: ["mobile-band-membership", profileId],
    enabled: Boolean(profileId),
    staleTime: 60_000,
    queryFn: async (): Promise<CompanionMembership[]> => {
      const { data, error } = await supabase.from("band_members")
        .select("band_id,member_status,bands:band_members_band_id_fkey(id,name,status,fame,total_fans,performance_count)")
        .eq("profile_id", profileId!).eq("member_status", "active")
        .order("joined_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as CompanionMembership[];
    },
  });

  const bands = eligibleCompanionBands(membership.data ?? []);
  const selectedBand = bands.find((band) => band.id === preferredBandId) ?? bands[0] ?? null;
  const bandId = selectedBand?.id ?? null;

  const gigs = useQuery({
    queryKey: ["mobile-band-upcoming-gigs", profileId, bandId],
    enabled: Boolean(profileId && bandId),
    staleTime: 60_000,
    queryFn: async (): Promise<CompanionGig[]> => {
      const cutoff = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase.from("gigs")
        .select("id,band_id,scheduled_date,scheduled_end,result_ready_at,status,setlist_id,tour_id,tickets_sold,predicted_tickets,venues:venues!gigs_venue_id_fkey(name,capacity,location,cities:city_id(id,name,timezone))")
        .eq("band_id", bandId!)
        .in("status", ["scheduled", "confirmed", 'in_progress', 'ready_for_completion', 'processing_outcome'])
        .gte("scheduled_date", cutoff)
        .order("scheduled_date", { ascending: true }).limit(20);
      if (error) throw error;
      return (data ?? []) as unknown as CompanionGig[];
    },
  });

  const outcomes = useQuery({
    queryKey: ["mobile-band-gig-outcomes", profileId, bandId],
    enabled: Boolean(profileId && bandId),
    staleTime: 60_000,
    queryFn: async (): Promise<CompanionGigOutcome[]> => {
      const { data, error } = await supabase.from("gig_outcomes")
        .select("id,band_id,gig_id,venue_name,performance_grade,actual_attendance,fame_gained,created_at")
        .eq("band_id", bandId!).order("created_at", { ascending: false }).limit(3);
      if (error) throw error;
      return (data ?? []) as unknown as CompanionGigOutcome[];
    },
  });

  const refresh = async () => {
    await membership.refetch();
    if (bandId) await Promise.all([gigs.refetch(), outcomes.refetch()]);
  };

  return { profileId, isProfileLoading, profileError, bands, selectedBand, setPreferredBandId,
    membership, gigs, outcomes, refresh };
}
