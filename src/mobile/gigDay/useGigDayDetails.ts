import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CompanionGig } from "../band/mobileBandSnapshot";

export interface GigDaySong {
  id: string;
  position: number;
  is_encore: boolean | null;
  songs: { title: string; duration_seconds: number | null } | null;
}

export interface GigDaySetlist { name: string; songs: GigDaySong[] }

export interface GigDayTravelLeg {
  id: string;
  departure_date: string | null;
  arrival_date: string | null;
  travel_mode: string | null;
  status: string | null;
  from_city: { name: string } | null;
  to_city: { name: string } | null;
}

/** Only reads the chosen band's assigned setlist and a tour leg arriving at the venue city before this gig. */
export function useGigDayDetails(profileId: string | null, bandId: string | null, gig: CompanionGig | null) {
  const setlist = useQuery({
    queryKey: ["mobile-gig-day-setlist", profileId, bandId, gig?.id, gig?.setlist_id],
    enabled: Boolean(profileId && bandId && gig?.setlist_id),
    staleTime: 60_000,
    queryFn: async (): Promise<GigDaySetlist | null> => {
      const { data: assigned, error: assignedError } = await supabase.from("setlists")
        .select("id,name").eq("id", gig!.setlist_id!).eq("band_id", bandId!).maybeSingle();
      if (assignedError) throw assignedError;
      if (!assigned) return null;

      const { data: songs, error: songsError } = await supabase.from("setlist_songs")
        .select("id,position,is_encore,songs(title,duration_seconds)")
        .eq("setlist_id", assigned.id).order("position", { ascending: true });
      if (songsError) throw songsError;
      return { name: assigned.name, songs: (songs ?? []) as unknown as GigDaySong[] };
    },
  });

  const travel = useQuery({
    queryKey: ["mobile-gig-day-travel", profileId, bandId, gig?.id, gig?.tour_id, gig?.venues?.cities?.id],
    enabled: Boolean(profileId && bandId && gig?.tour_id && gig?.venues?.cities?.id),
    staleTime: 60_000,
    queryFn: async (): Promise<GigDayTravelLeg | null> => {
      const start = new Date(gig!.scheduled_date).getTime();
      const { data, error } = await supabase.from("tour_travel_legs")
        .select("id,departure_date,arrival_date,travel_mode,status,from_city:cities!tour_travel_legs_from_city_id_fkey(name),to_city:cities!tour_travel_legs_to_city_id_fkey(name),tours!inner(band_id)")
        .eq("tour_id", gig!.tour_id!).eq("to_city_id", gig!.venues!.cities!.id!)
        .eq("tours.band_id", bandId!)
        .gte("arrival_date", new Date(start - 72 * 60 * 60 * 1000).toISOString())
        .lte("arrival_date", gig!.scheduled_date)
        .neq("status", "cancelled")
        .order("arrival_date", { ascending: false }).limit(1);
      if (error) throw error;
      return ((data ?? [])[0] ?? null) as GigDayTravelLeg | null;
    },
  });

  return { setlist, travel };
}
