import { uiV2Class } from "@/config/uiV2";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Building2, MapPin, Plane, RefreshCw, Ticket } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { useMobileVisibleClock } from "../hooks/useMobileForeground";
import { splitTrips, transportLabel, tripArrival, tripDeparture, tripPhase, type CompanionTrip } from "../travel/mobileTravel";

interface CityGig { id: string; scheduled_date: string; bands: { name: string } | null; venues: { name: string } | null }
type CityInfo = { id?: string; name?: string | null; country?: string | null; population?: number | null; music_scene?: number | null; dominant_genre?: string | null; timezone?: string | null };

const stamp = (value: number | null) => value === null ? "Time not recorded"
  : new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const place = (city: CompanionTrip["to_city"]) => city ? city.name : "Unknown city";

function TripRow({ trip, now }: { trip: CompanionTrip; now: Date }) {
  const phase = tripPhase(trip, now);
  return <li className="space-y-1 rounded-xl border p-3">
    <div className="flex items-start justify-between gap-2">
      <p className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-sm font-semibold"><span className="[overflow-wrap:anywhere]">{place(trip.from_city)}</span><ArrowRight className="h-3.5 w-3.5 shrink-0" aria-label="to" /><span className="[overflow-wrap:anywhere]">{place(trip.to_city)}</span></p>
      <MobileStatusBadge tone={phase.travelling ? "info" : trip.status === "completed" ? "success" : "neutral"}>{phase.label}</MobileStatusBadge>
    </div>
    <p className="text-xs text-muted-foreground">{transportLabel(trip.transport_type)} · Departs {stamp(tripDeparture(trip))} · Arrives {stamp(tripArrival(trip))}</p>
  </li>;
}

export default function MobileTravel() {
  const navigate = useNavigate();
  const now = useMobileVisibleClock(30_000);
  const { profileId, isLoading: isProfileLoading } = useActiveProfile();
  const { currentCity, profile, loading, refetch } = useGameData();
  const ready = !loading && !!profileId && profile?.id === profileId;
  const city = (ready ? currentCity : null) as CityInfo | null;

  const trips = useQuery({
    queryKey: ["mobile-travel-trips", profileId],
    enabled: Boolean(profileId),
    staleTime: 30_000,
    queryFn: async (): Promise<CompanionTrip[]> => {
      const { data, error } = await (supabase as any).from("player_travel_history")
        .select("id,status,transport_type,scheduled_departure_time,departure_time,arrival_time,from_city:cities!player_travel_history_from_city_id_fkey(name,country),to_city:cities!player_travel_history_to_city_id_fkey(name,country)")
        .eq("profile_id", profileId).neq("status", "cancelled").order("departure_time", { ascending: false }).limit(15);
      if (error) throw error;
      return (data ?? []) as CompanionTrip[];
    },
  });

  const gigs = useQuery({
    queryKey: ["mobile-city-gigs", city?.id],
    enabled: Boolean(city?.id),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<CityGig[]> => {
      const from = new Date();
      const to = new Date(from.getTime() + 7 * 24 * 60 * 60 * 1000);
      const { data, error } = await (supabase as any).from("gigs")
        .select("id,scheduled_date,bands:bands!gigs_band_id_fkey(name),venues:venues!gigs_venue_id_fkey!inner(name,city_id)")
        .eq("venues.city_id", city!.id).in("status", ["scheduled", "confirmed"])
        .gte("scheduled_date", from.toISOString()).lte("scheduled_date", to.toISOString())
        .order("scheduled_date", { ascending: true }).limit(8);
      if (error) throw error;
      return (data ?? []) as CityGig[];
    },
  });

  const { current, past } = splitTrips(trips.data ?? [], now);
  let localTime: string | null = null;
  if (city?.timezone) { try { localTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", weekday: "short", timeZone: city.timezone }).format(now); } catch { localTime = null; } }

  return <MobilePageShell>
    <div className={uiV2Class ? "flex min-w-0 items-start gap-2" : "flex items-center gap-2"}>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Travel & city" description="Where you are, where you're heading and what's on nearby." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh travel" disabled={!profileId || trips.isFetching} onClick={() => { void refetch(); void trips.refetch(); void gigs.refetch(); }}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character to see where they are." /></MobileSectionCard> : <>
      <MobileSectionCard title="You are in" subtitle="Last loaded location for this character.">
        {!ready ? <SkeletonCard /> : !city?.name ? <EmptyState icon={<MapPin className="h-6 w-6" />} title="Location unavailable" message="Your character's city could not be read. Refresh to try again." /> : <div className="space-y-3">
          <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><MapPin className="h-5 w-5" aria-hidden /></span>
            <div className="min-w-0"><p className="text-xl font-bold [overflow-wrap:anywhere]">{city.name}</p><p className="text-xs text-muted-foreground">{[city.country, localTime ? `Local time ${localTime}` : null].filter(Boolean).join(" · ")}</p></div></div>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-sm font-bold tabular-nums">{typeof city.population === "number" ? city.population.toLocaleString("en-GB") : "—"}</p><p className="text-[11px] text-muted-foreground">Population</p></div>
            <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-sm font-bold tabular-nums">{typeof city.music_scene === "number" ? city.music_scene : "—"}</p><p className="text-[11px] text-muted-foreground">Music scene</p></div>
            <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-sm font-bold [overflow-wrap:anywhere]">{city.dominant_genre || "—"}</p><p className="text-[11px] text-muted-foreground">Top genre</p></div>
          </div>
        </div>}
      </MobileSectionCard>

      <MobileSectionCard title="Trips" subtitle="Booked and ongoing journeys, then your most recent ones.">
        {trips.isLoading ? <SkeletonCard /> : trips.isError ?
          <MobileErrorState message="Your trips could not be loaded. Try again before assuming nothing is booked." onRetry={() => void trips.refetch()} /> : <div className="space-y-3">
          {current.length ? <ul className="space-y-2" aria-label="Booked and ongoing trips">{current.map((trip) => <TripRow key={trip.id} trip={trip} now={now} />)}</ul> :
            <EmptyState icon={<Plane className="h-6 w-6" />} title="No trips booked" message="Journeys you book in the full game will count down here." />}
          {past.length > 0 && <><p className="text-sm font-semibold">Recent journeys</p>
            <ul className="space-y-2" aria-label="Recent journeys">{past.map((trip) => <TripRow key={trip.id} trip={trip} now={now} />)}</ul></>}
        </div>}
      </MobileSectionCard>

      {city?.id && <MobileSectionCard title={`On in ${city.name}`} subtitle="Shows booked here over the next seven days.">
        {gigs.isLoading ? <SkeletonCard /> : gigs.isError ?
          <MobileErrorState message="Local shows could not be loaded." onRetry={() => void gigs.refetch()} /> : !gigs.data?.length ?
          <EmptyState icon={<Building2 className="h-6 w-6" />} title="No shows listed this week" message="Nothing is booked in this city for the next seven days." /> :
          <ul className="space-y-2" aria-label="Shows in this city">{gigs.data.map((gig) => <li key={gig.id} className="flex items-start gap-3 rounded-xl border p-3">
            <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold [overflow-wrap:anywhere]">{gig.bands?.name ?? "Artist to be confirmed"}</p>
              <p className="text-xs text-muted-foreground">{gig.venues?.name ?? "Venue to be confirmed"} · {stamp(Date.parse(gig.scheduled_date))}</p></div>
          </li>)}</ul>}
      </MobileSectionCard>}
    </>}
    <p className="px-2 text-xs text-muted-foreground">Booking travel and buying tickets stay in the full desktop game.</p>
  </MobilePageShell>;
}
