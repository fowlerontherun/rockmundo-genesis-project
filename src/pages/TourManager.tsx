import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { LiveWorkspaceHeader } from "@/components/gig/LiveWorkspaceHeader";
import { validRouteCoordinates, calendarDayLabel, itineraryGapDays } from "@/components/tours/tourPresentation";
import { gigDisplayStatus } from "@/utils/gigDisplayStatus";
import { TourSupportInviteShortcut } from '@/components/tours/TourSupportInviteShortcut';
import { BookedTourSupportDialog } from '@/components/tours/BookedTourSupportDialog';
import { SupportMarketplacePanel } from '@/features/support-bands/SupportMarketplacePanel';
import { TourPoster } from '@/components/game-art/TourPoster';
import WorldAtlas from "@/components/map/WorldAtlas";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  MapPin,
  Calendar,
  Users,
  DollarSign,
  Plus,
  Map as MapIcon,
  Music,
  Ticket,
  ChevronRight,
  Loader2,
  ChevronLeft,
  Star,
  History,
  Sparkles,
  XCircle,
  ListMusic,
  TrendingUp,
  Share2,
} from "lucide-react";
import { AvatarShareStudio } from "@/features/shareable-moments/CharacterShareStudio";
import type { CharacterProfileShareMoment } from "@/features/shareable-moments/characterProfile";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { format } from "date-fns";
import { TourWizard } from "@/components/tours/TourWizard";
import { TourDetailPanel } from "@/components/tours/TourDetailPanel";
import { MUSIC_GENRES } from "@/data/genres";
import { getBandFameTitle } from "@/utils/bandFame";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { TourRouteMap, type RoutePoint } from "@/components/tours/TourRouteMap";
import { useBandTourTotals } from "@/hooks/useTourStats";
import { useTourTravelRepair } from "@/hooks/useTourTravelRepair";
import { useTourCatchUp } from "@/hooks/useTourCatchUp";
import { useTourCancellation } from "@/hooks/useTourCancellation";
import { BandLiveWorkflowNav } from "@/components/band/BandLiveWorkflowNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { shouldOfferSharePrompt } from "@/features/shareable-moments/prompts";
import { referralAwareDestination } from "@/features/shareable-moments/referralDestination";

interface Tour {
  id: string;
  name: string;
  band_id: string;
  user_id: string;
  status: string;
  start_date: string;
  end_date: string;
  total_revenue: number;
  description: string | null;
  created_at: string;
  total_upfront_cost?: number;
  scope?: string | null;
  travel_mode?: string | null;
  stage_setup_tier?: string | null;
  sponsor_cash_value?: number | null;
  merch_boost_multiplier?: number | null;
  support_revenue_share?: number | null;
  cancelled?: boolean | null;
  cancellation_date?: string | null;
  rescheduled_at?: string | null;
  reschedule_count?: number | null;
  original_start_date?: string | null;
  original_end_date?: string | null;
  band: {
    id: string;
    name: string;
    fame: number | null;
    genre: string | null;
    total_fans: number | null;
    logo_url?: string | null;
  } | null;
}

interface TourVenue {
  id: string;
  tour_id: string;
  venue_id: string;
  date: string;
  ticket_price: number | null;
  tickets_sold: number;
  revenue: number;
  status: string;
  venue: {
    name: string;
    capacity: number;
    city: {
      name: string;
      country: string;
      latitude?: number | null;
      longitude?: number | null;
    } | null;
  } | null;
  // Gig-specific data
  gig_id: string | null;
  gig_status: string | null;
  gig_tickets_sold: number | null;
  gig_revenue: number | null;
  overall_rating: number | null;
  performance_grade: string | null;
  setlist_id: string | null;
  setlist_name: string | null;
  setlist_song_count: number | null;
}

const OTHER_TOURS_PER_PAGE = 10;

const TourManager = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const tourTab = requestedTab === "explore" || requestedTab === "play-together" ? requestedTab : "my-tours";
  const requestedCityId = searchParams.get("cityId");
  const inviteBandId = searchParams.get("inviteBand");
  const inviteTourId = searchParams.get("tour") ?? undefined;
  const creatingTourPoster = searchParams.get("shareCreate") === "tour";
  const { profileId } = useActiveProfile();
  const { data: primaryBand, isLoading: loadingPrimaryBand } = usePrimaryBand();
  const currentBandId = primaryBand?.band_id ?? primaryBand?.bands?.id;
  const { data: bandTotals, isLoading: totalsLoading, isError: totalsError } = useBandTourTotals(currentBandId);
  const [selectedTour, setSelectedTour] = useState<Tour | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [shareMoment, setShareMoment] = useState<CharacterProfileShareMoment | null>(null);
  const [wizardOpen, setWizardOpen] = useState(() => Boolean(requestedCityId));
  const [draftRouteCityIds, setDraftRouteCityIds] = useState<string[]>(() => requestedCityId ? [requestedCityId] : []);

  // Other tours filters
  const [fameFilter, setFameFilter] = useState<string>("all");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [otherToursPage, setOtherToursPage] = useState(1);

  const { data: atlasCities = [] } = useQuery({
    queryKey: ["tour-atlas-cities"],
    enabled: tourTab === "explore",
    queryFn: async () => {
      const cities: Array<{ id: string; name: string; country: string; latitude: number | null; longitude: number | null }> = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from("cities")
          .select("id, name, country, latitude, longitude")
          .order("name").order("id").range(offset, offset + 499);
        if (error) throw error;
        cities.push(...(data ?? []).map(city => ({ ...city, country: city.country ?? "" })));
        if (!data || data.length < 500) break;
      }
      return cities;
    },
  });

  // Fetch user's band tours - split by status
  const { data: myTours = [], isLoading: loadingMyTours, isError: myToursError, refetch: retryMyTours } = useQuery({
    queryKey: ["my-tours", currentBandId],
    queryFn: async () => {
      if (!currentBandId) return [];
      const tours: Tour[] = [];
      for (let offset = 0; offset < 100_000; offset += 500) {
        const { data, error } = await supabase
        .from("tours")
        .select(
          `
 *,
 band:bands!tours_band_id_fkey(id, name, fame, genre, total_fans, logo_url)
 `,
        )
        .eq("band_id", currentBandId)
        .order("start_date", { ascending: false })
        .range(offset,offset+499);
        if (error) throw error;
        tours.push(...((data ?? []) as Tour[]));
        if ((data?.length ?? 0) < 500) return tours;
      }
      throw new Error("Tour history exceeds pagination safety limit");

    },
    enabled: !!currentBandId,
  });
  // Failed own-tour queries must not be presented as an empty tour history.

  // Classify every owned tour instead of silently dropping legacy/booked lifecycle states.
  // Tour dates are calendar dates, so the final day remains current until local end-of-day.
  const now = new Date();
  const terminalTourStatuses = new Set(["completed", "cancelled"]);
  const localTourDate = (value: string | null | undefined) => value && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`) : value ? new Date(value) : new Date(NaN);
  const safeTourDateLabel = (value: string | null | undefined, pattern: string) => {
    const date = localTourDate(value);
    return Number.isNaN(date.getTime()) ? "Date to be confirmed" : format(date, pattern);
  };
  const endOfTourDay = (value: string) => {
    const date = localTourDate(value);
    if (Number.isNaN(date.getTime())) return date;
    date.setHours(23, 59, 59, 999);
    return date;
  };
  const currentTours = myTours.filter((t) => {
    if (terminalTourStatuses.has(t.status)) return false;
    const startDate = localTourDate(t.start_date);
    const endDate = endOfTourDay(t.end_date);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return t.status === "active";
    return startDate <= now && endDate >= now;
  });
  const upcomingTours = myTours.filter((t) => {
    if (terminalTourStatuses.has(t.status)) return false;
    const startDate = localTourDate(t.start_date);
    return Number.isNaN(startDate.getTime())
      ? t.status !== "active"
      : startDate > now;
  });
  const historicTours = myTours.filter((t) => {
    if (terminalTourStatuses.has(t.status)) return true;
    const endDate = endOfTourDay(t.end_date);
    return !Number.isNaN(endDate.getTime()) && endDate < now;
  });

  useEffect(() => {
    if (shareMoment) return;
    const completed = historicTours.find((tour) => tour.status === "completed");
    if (!completed || !shouldOfferSharePrompt("tour-completed", completed.id)) return;
    void (async () => {
      let destinationUrl = `${window.location.origin}/tour-manager?tour=${completed.id}`;
      try { destinationUrl = await referralAwareDestination(profileId, destinationUrl, "tour_share"); }
      catch (error) { console.warn("Tour referral URL unavailable; using direct tour link", error); }
      setShareMoment({
      version: 1,
      promptOnly: true,
      promptKind: "tour-completed",
      promptSourceId: completed.id,
      promptLabel: "Share completed tour",
      type: "tour",
      id: completed.id,
      eyebrow: "TOUR COMPLETE",
      headline: completed.name,
      subheadline: completed.band?.name ? `${completed.band.name} completed the tour` : "Tour completed in RockMundo",
      metrics: [
        { label: "Started", value: format(new Date(completed.start_date), "MMM d, yyyy") },
        { label: "Finished", value: format(new Date(completed.end_date), "MMM d, yyyy") },
        ...(completed.total_revenue ? [{ label: "Revenue", value: `${completed.total_revenue.toLocaleString()}` }] : []),
      ].slice(0, 4),
      artworkUrl: completed.band?.logo_url ?? null,
      destinationUrl,
      referralCode: null,
      createdAt: new Date().toISOString(),
    });
    })().catch(error => console.error("Unable to prepare tour share prompt", error));
  }, [historicTours, shareMoment, profileId]);

  const { cancelTour } = useTourCancellation();
  const {
    regenerateTravelLegs,
    syncMemberTravel,
  } = useTourTravelRepair();
  const { catchUp } = useTourCatchUp();

  const { data: otherToursData, isLoading: loadingOtherTours, isError: otherToursError, refetch: retryOtherTours } = useQuery({
    enabled: tourTab === "explore",
    queryKey: [
      "other-tours",
      currentBandId,
      fameFilter,
      genreFilter,
      otherToursPage,
    ],
    queryFn: async () => {
      let query = supabase
        .from("tours")
        .select(
          `
 *,
 band:bands!tours_band_id_fkey(id, name, fame, genre, total_fans, logo_url)
 `,
          { count: "exact" },
        )
        .eq("status", "active")
        .order("start_date", { ascending: true });

      if (currentBandId) {
        query = query.neq("band_id", currentBandId);
      }

      const allTours: Tour[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await query.range(offset, offset + 499);
        if (error) throw error;
        allTours.push(...((data ?? []) as Tour[]));
        if (!data || data.length < 500) break;
      }
      let tours = allTours;

      // Client-side filtering for fame and genre
      if (fameFilter !== "all") {
        tours = tours.filter((t) => {
          const fame = t.band?.fame ?? 0;
          if (fameFilter === "local") return fame < 1000;
          if (fameFilter === "regional") return fame >= 1000 && fame < 5000;
          if (fameFilter === "national") return fame >= 5000 && fame < 20000;
          if (fameFilter === "international") return fame >= 20000;
          return true;
        });
      }

      if (genreFilter !== "all") {
        tours = tours.filter((t) => t.band?.genre === genreFilter);
      }

      const totalCount = tours.length;
      const from = (otherToursPage - 1) * OTHER_TOURS_PER_PAGE;
      return { tours: tours.slice(from, from + OTHER_TOURS_PER_PAGE), totalCount };
    },
  });

  const otherToursTotalPages = Math.ceil(
    (otherToursData?.totalCount ?? 0) / OTHER_TOURS_PER_PAGE,
  );

  // Fetch tour venues/dates for selected tour with associated gig setlists
  const { data: tourVenues = [], isLoading: loadingVenues, isError: venuesError, refetch: retryTourVenues } = useQuery({
    queryKey: ["tour-venues", selectedTour?.id],
    queryFn: async () => {
      if (!selectedTour?.id) return [];
      const { data, error } = await supabase
        .from("tour_venues")
        .select(
          `
 id,
 tour_id,
 venue_id,
 date,
 ticket_price,
 tickets_sold,
 revenue,
 status,
 city_id
 `,
        )
        .eq("tour_id", selectedTour.id)
        .order("date", { ascending: true });

      if (error) throw error;

      // Fetch venue details and gigs separately
      const venueIdSet = new Set<string>();
      const cityIdSet = new Set<string>();
      (data || []).forEach((tv) => {
        if (tv.venue_id) venueIdSet.add(tv.venue_id);
        if (tv.city_id) cityIdSet.add(tv.city_id);
      });
      const venueIds = Array.from(venueIdSet);
      const cityIds = Array.from(cityIdSet);

      const [venuesResult, citiesResult, gigsResult] = await Promise.all([
        venueIds.length > 0
          ? supabase
              .from("venues")
              .select("id, name, capacity, city_id")
              .in("id", venueIds)
          : Promise.resolve({ data: [], error: null }),
        cityIds.length > 0
          ? supabase
              .from("cities")
              .select("id, name, country, latitude, longitude")
              .in("id", cityIds)
          : Promise.resolve({ data: [], error: null }),
        // Fetch gigs for this tour (no relational join so metrics never fail due FK/join ambiguity)
        supabase
          .from("gigs")
          .select(
            `
 id,
 venue_id,
 scheduled_date,
 setlist_id,
 tickets_sold,
 payment,
 status,
 scheduled_end,
 result_ready_at
 `,
          )
          .eq("tour_id", selectedTour.id),
      ]);

      if (venuesResult.error) throw venuesResult.error;
      if (citiesResult.error) throw citiesResult.error;
      if (gigsResult.error) throw gigsResult.error;
      const extraIds = [...new Set((venuesResult.data ?? []).map(v => v.city_id).filter((id): id is string => typeof id === "string" && id.length > 0 && !cityIdSet.has(id)))];
      const extraCities = extraIds.length ? await supabase.from("cities")
        .select("id, name, country, latitude, longitude").in("id", extraIds) : { data: [], error: null };
      if (extraCities.error) throw extraCities.error;

      // Fetch gig outcomes for ratings/revenue and setlist names independently
      const gigIds = (gigsResult.data || []).map((g: any) => g.id);
      const setlistIds = Array.from(
        new Set(
          (gigsResult.data || [])
            .map((g: any) => g.setlist_id)
            .filter((id: string | null) => !!id),
        ),
      ) as string[];

      const [outcomesResult, setlistsResult] = await Promise.all([
        gigIds.length > 0
          ? supabase
              .from("gig_outcomes")
              .select(
                "gig_id, overall_rating, performance_grade, ticket_revenue, net_profit",
              )
              .in("gig_id", gigIds)
          : Promise.resolve({ data: [], error: null }),
        setlistIds.length > 0
          ? supabase.from("setlists").select("id, name, setlist_songs(count)").in("id", setlistIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (outcomesResult.error) throw outcomesResult.error;
      if (setlistsResult.error) throw setlistsResult.error;

      const venuesMap: Record<
        string,
        { id: string; name: string; capacity: number; city_id: string | null }
      > = {};
      const citiesMap: Record<
        string,
        {
          id: string;
          name: string;
          country: string;
          latitude: number | null;
          longitude: number | null;
        }
      > = {};
      const setlistsMap: Record<string, { id: string; name: string; setlist_songs?: Array<{ count: number }> }> = {};
      // Key gigs by venue+day so repeated venues and time-of-day differences don't break matching.
      const gigsMap: Record<
        string,
        {
          id: string;
          setlist_id: string | null;
          setlist_name: string | null;
          setlist_song_count: number | null;
          tickets_sold: number | null;
          payment: number | null;
          status: string | null;
        }
      > = {};
      const outcomesMap: Record<
        string,
        {
          overall_rating: number | null;
          performance_grade: string | null;
          ticket_revenue: number | null;
          net_profit: number | null;
        }
      > = {};

      const dayKey = (iso: string | null | undefined) => {
        if (!iso) return "";
        // Use substring to avoid timezone-related date shifts
        // Both tour_venues.date and gigs.scheduled_date store YYYY-MM-DD at the start
        return typeof iso === "string" ? iso.substring(0, 10) : "";
      };

      (venuesResult.data || []).forEach((v) => {
        venuesMap[v.id] = v;
      });
      [...(citiesResult.data || []), ...(extraCities.data || [])].forEach((c) => {
        citiesMap[c.id] = c;
      });
      (setlistsResult.data || []).forEach((s: any) => {
        setlistsMap[s.id] = s;
      });
      const gigOccurrences = new Map<string, number>();
      (gigsResult.data || []).slice().sort((a: any, b: any) => String(a.scheduled_date).localeCompare(String(b.scheduled_date))).forEach((g: any) => {
        if (g.venue_id) {
          const baseKey = `${g.venue_id}|${dayKey(g.scheduled_date)}`;
          const occurrence = gigOccurrences.get(baseKey) ?? 0;
          gigOccurrences.set(baseKey, occurrence + 1);
          const key = `${baseKey}|${occurrence}`;
          gigsMap[key] = {
            id: g.id,
            setlist_id: g.setlist_id,
            setlist_name: g.setlist_id
              ? (setlistsMap[g.setlist_id]?.name ?? null)
              : null,
            setlist_song_count: g.setlist_id ? (setlistsMap[g.setlist_id]?.setlist_songs?.[0]?.count ?? null) : null,
            tickets_sold: g.tickets_sold ?? null,
            payment: g.payment ?? null,
            status: gigDisplayStatus(g),
          };
        }
      });
      (outcomesResult.data || []).forEach((o: any) => {
        outcomesMap[o.gig_id] = {
          overall_rating: o.overall_rating,
          performance_grade: o.performance_grade,
          ticket_revenue: o.ticket_revenue,
          net_profit: o.net_profit,
        };
      });

      const stopOccurrences = new Map<string, number>();
      return (data || []).map((tv) => {
        const venue = tv.venue_id ? venuesMap[tv.venue_id] : null;
        const city = venue?.city_id
          ? citiesMap[venue.city_id]
          : tv.city_id
            ? citiesMap[tv.city_id]
            : null;
        const baseGigKey = tv.venue_id ? `${tv.venue_id}|${dayKey(tv.date)}` : "";
        const occurrence = stopOccurrences.get(baseGigKey) ?? 0;
        stopOccurrences.set(baseGigKey, occurrence + 1);
        const gigKey = baseGigKey ? `${baseGigKey}|${occurrence}` : "";
        const gig = gigKey ? gigsMap[gigKey] : null;
        const outcome = gig?.id ? outcomesMap[gig.id] : null;
        return {
          ...tv,
          venue: venue
            ? {
                name: venue.name,
                capacity: venue.capacity,
                city: city
                  ? {
                      name: city.name,
                      country: city.country,
                      latitude: city.latitude,
                      longitude: city.longitude,
                    }
                  : null,
              }
            : null,
          gig_id: gig?.id || null,
          gig_status: gig?.status || null,
          gig_tickets_sold: gig?.tickets_sold ?? null,
          gig_revenue: outcome?.ticket_revenue ?? null,
          overall_rating: outcome?.overall_rating ?? null,
          performance_grade: outcome?.performance_grade || null,
          setlist_id: gig?.setlist_id || null,
          setlist_name: gig?.setlist_name || null,
          setlist_song_count: gig?.setlist_song_count || null,
        };
      }) as TourVenue[];
    },
    enabled: !!selectedTour?.id,
  });

  const activeTourCount = currentTours.length;
  const totalRevenue = bandTotals?.totalRevenue;
  const totalFame = bandTotals?.totalFame;
  const upcomingTourCount = upcomingTours.length;

  const getStatusBadge = (status: string) => {
    if (status === "cancelled") {
      return (
        <Badge variant="destructive" className="gap-1">
          <XCircle className="h-3 w-3" />
          Cancelled
        </Badge>
      );
    }
    const variants: Record<
      string,
      "default" | "secondary" | "destructive" | "outline"
    > = {
      active: "default",
      scheduled: "secondary",
      completed: "outline",
    };
    return (
      <Badge variant={variants[status] || "outline"} className="capitalize">
        {status}
      </Badge>
    );
  };

  const getRescheduleBadge = (tour: Tour) => {
    if (!tour.rescheduled_at || tour.status === "cancelled") return null;
    return (
      <Badge
        variant="outline"
        className="gap-1 text-amber-500 border-amber-500/40 bg-amber-500/5"
      >
        <History className="h-3 w-3" />
        Rescheduled
        {(tour.reschedule_count ?? 0) > 1 ? ` ×${tour.reschedule_count}` : ""}
      </Badge>
    );
  };

  const promoteTour = async (tour: Tour) => {
    const { data: stops, error: stopsError } = await (supabase as any)
      .from("tour_venues")
      .select("date, city_id, cities:city_id(name, country)")
      .eq("tour_id", tour.id)
      .order("date", { ascending: true });
    if (stopsError) { toast.error("Unable to load tour stops for the poster. Please retry."); return; }
    const seenCityIds = new Set<string>();
    const uniqueCities = (stops || []).flatMap((stop: any) => {
      const id = String(stop.city_id ?? "");
      if (!id || seenCityIds.has(id) || !stop.cities?.name) return [];
      seenCityIds.add(id);
      return [`${stop.cities.name}${stop.cities.country ? `, ${stop.cities.country}` : ""}`];
    }) as string[];
    setShareMoment({
      version: 1,
      type: "tour",
      id: `promo:${tour.id}`,
      eyebrow: "ON TOUR",
      headline: tour.name,
      subheadline: uniqueCities.length ? uniqueCities.slice(0, 5).join(" · ") : `${tour.band?.name || "RockMundo band"} · ${tour.band?.genre || "Live"}`,
      metrics: [
        { label: "Starts", value: safeTourDateLabel(tour.start_date, "MMM d, yyyy") },
        { label: "Ends", value: safeTourDateLabel(tour.end_date, "MMM d, yyyy") },
        ...(stops?.length ? [{ label: "Shows", value: String(stops.length) }] : []),
        ...(uniqueCities.length ? [{ label: "Cities", value: String(uniqueCities.length) }] : []),
      ].slice(0, 4),
      artworkUrl: tour.band?.logo_url ?? null,
      routeStops: uniqueCities.slice(0, 8),
      destinationUrl: `${window.location.origin}/tour-manager?tour=${tour.id}`,
      referralCode: null,
      visualTheme: "neon",
      visualLayout: "hero",
      createdAt: new Date().toISOString(),
    });
  };

  const openTourDetails = (tour: Tour) => {
    setSelectedTour(tour);
    setDetailsOpen(true);
  };

  const TourCard = ({
    tour,
    showBandInfo = false,
  }: {
    tour: Tour;
    showBandInfo?: boolean;
  }) => {
    const isCancelled = tour.status === "cancelled";
    const canPromote = !showBandInfo && !isCancelled && !terminalTourStatuses.has(tour.status);
    return (
      <Card
        className={cn(
          uiV2Class ? "rm-game-panel min-w-0 hover:border-primary/50" : "hover:border-primary/50 transition-colors",
          isCancelled &&
            "opacity-70 border-destructive/40 bg-destructive/[0.02]",
        )}
      >
        <CardHeader className={uiV2Class ? "p-2 pb-2" : "p-3 pb-4"}>
          <TourPoster
            id={tour.id}
            name={tour.name}
            band={tour.band?.name || "Unknown Band"}
            logo={tour.band?.logo_url}
            dates={`${safeTourDateLabel(tour.start_date, "MMM d, yyyy")} – ${safeTourDateLabel(tour.end_date, "MMM d, yyyy")}`}
            cancelled={isCancelled}
            badges={<>{getStatusBadge(tour.status)}{getRescheduleBadge(tour)}</>}
          />
          {showBandInfo && tour.band?.fame !== null && tour.band?.fame !== undefined && (
            <div className="pt-2"><Badge variant="outline" className="text-xs">
              <TrendingUp className="h-3 w-3 mr-1" />{getBandFameTitle(tour.band.fame)}
            </Badge></div>
          )}
        </CardHeader>
        <CardContent className={uiV2Class ? "space-y-2 p-3 pt-0" : "space-y-3"}>
          {isCancelled && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive flex items-center gap-1.5">
              <XCircle className="h-3.5 w-3.5" />
              Cancelled
              {tour.cancellation_date
                ? ` on ${safeTourDateLabel(tour.cancellation_date, "MMM d, yyyy")}`
                : ""}
              — all remaining shows and travel were cancelled.
            </div>
          )}
          {tour.rescheduled_at && !isCancelled && tour.original_start_date && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" />
              Rescheduled — was{" "}
              {safeTourDateLabel(tour.original_start_date, "MMM d")}
              {tour.original_end_date
                ? ` – ${safeTourDateLabel(tour.original_end_date, "MMM d, yyyy")}`
                : ""}
              .
            </div>
          )}
          <div className="flex items-center gap-3 flex-wrap">
            {showBandInfo && tour.band?.genre && (
              <Badge variant="secondary">{tour.band.genre}</Badge>
            )}
            {tour.scope && (
              <Badge variant="outline" className="capitalize text-xs">
                {tour.scope}
              </Badge>
            )}
            {tour.stage_setup_tier && tour.stage_setup_tier !== "basic" && (
              <Badge variant="outline" className="capitalize text-xs">
                <Sparkles className="h-3 w-3 mr-0.5" />
                {tour.stage_setup_tier}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-sm">
            <span className="text-muted-foreground">Recorded revenue</span>
            <DollarSign className="h-4 w-4 text-green-500" />
            <span className="font-bold tabular-nums text-green-500">
              {tour.total_revenue == null ? "Unavailable" : `${tour.total_revenue.toLocaleString()}`}
            </span>
          </div>
          {tour.description && (
            <p className="text-sm text-muted-foreground line-clamp-2">
              {tour.description}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="flex-1 min-h-10" onClick={() => openTourDetails(tour)}>
              View Details
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
            {canPromote && (
              <Button variant="outline" size="sm" onClick={() => promoteTour(tour)}>
                <Share2 className="h-4 w-4 mr-1" /> Create tour poster
              </Button>
            )}
          </div>
          {tour.band_id === currentBandId && <BookedTourSupportDialog tourId={tour.id} bandId={tour.band_id} tourName={tour.name} status={tour.status} />}
        </CardContent>
      </Card>
    );
  };

  const EmptyState = ({
    icon: Icon,
    title,
    description,
    action,
  }: {
    icon: any;
    title: string;
    description: string;
    action?: React.ReactNode;
  }) => (
    <Card>
      <CardContent className="py-12 text-center">
        <Icon className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">{title}</h3>
        <p className="text-muted-foreground mb-4">{description}</p>
        {action}
      </CardContent>
    </Card>
  );

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Tour Manager"
      subtitle="Plan and manage your band's tours"
      icon={MapIcon}
      backTo="/hub/band-live"
      headerActions={
        <Button disabled={!currentBandId} title={!currentBandId ? "Join or select a band to create a tour" : undefined} onClick={() => { setDraftRouteCityIds([]); setWizardOpen(true); }} size="sm">
          <Plus className="h-4 w-4 mr-2" />
          Create Tour
        </Button>
      }
    >
      <BandLiveWorkflowNav current="tours" />
      {uiV2Class && <LiveWorkspaceHeader title={primaryBand?.bands?.name ? `${primaryBand.bands.name} · On the road` : "Tour management"} description="Plan routes, manage the road schedule and follow recorded performance results." scene="coach" metrics={[{label:"Current tours",value:currentBandId && !loadingMyTours && !loadingPrimaryBand && !myToursError ? activeTourCount : null},{label:"Upcoming tours",value:currentBandId && !loadingMyTours && !loadingPrimaryBand && !myToursError ? upcomingTourCount : null},{label:"Reported revenue",value:currentBandId && !totalsLoading && !totalsError && totalRevenue != null ? `${totalRevenue.toLocaleString()}` : null}]} actionLabel={currentBandId ? "Plan tour" : undefined} onAction={currentBandId ? () => {setDraftRouteCityIds([]);setWizardOpen(true);} : undefined} secondaryHref="/travel?tab=upcoming" secondaryLabel="Travel plans" />}
      {inviteBandId && (
        <div className="mb-4">
          {loadingPrimaryBand || loadingMyTours ? (
            <p role="status" className="text-sm text-muted-foreground">Loading booked tours…</p>
          ) : myToursError ? (
            <div role="alert" className="space-y-2">
              <p>Booked tours could not be loaded.</p>
              <Button variant="outline" size="sm" onClick={() => void retryMyTours()}>Retry booked tours</Button>
            </div>
          ) : currentBandId ? (
            <TourSupportInviteShortcut key={`${currentBandId}:${inviteBandId}:${inviteTourId ?? ''}`}
              bandId={currentBandId} targetBandId={inviteBandId} requestedTourId={inviteTourId} tours={myTours} />
          ) : (
            <p role="status" className="text-sm">Select a character with a band to invite tour support.</p>
          )}
        </div>
      )}
      {creatingTourPoster && (
        <Card className="mb-4 border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" />
              Choose a tour for your poster
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Use <strong>Create tour poster</strong> on one of your current or upcoming tours. Its real booked route, dates and band identity will be loaded into Share Studio.
            </p>
          </CardContent>
        </Card>
      )}
      <Tabs value={tourTab} onValueChange={(tab) => { const next = new URLSearchParams(searchParams); if (tab === "my-tours") next.delete("tab"); else next.set("tab", tab); setSearchParams(next); }} className="space-y-3">
        <SummaryTabsList label="Tour management sections" className="lg:grid-cols-3">
          <SummaryTab tab="my-tours" title="My tours" icon={Calendar}
            value={loadingMyTours || loadingPrimaryBand ? "Loading…" : myToursError ? "Unavailable" : !currentBandId ? "No band" : activeTourCount + upcomingTourCount}
            description={loadingMyTours || loadingPrimaryBand || myToursError || !currentBandId ? "Manage your band's tours" : `${activeTourCount} current · ${upcomingTourCount} upcoming`} />
          <SummaryTab tab="explore" title="Explore" icon={MapIcon} description="Tour destinations and other bands on the road" />
          <SummaryTab tab="play-together" title="Play Together" icon={Users} description="Tour support and collaboration" />
        </SummaryTabsList>

        <TabsContent value="my-tours" className="space-y-4">
          {currentBandId && <details className="rounded-xl border bg-card p-3">
            <summary className="min-h-8 cursor-pointer font-medium">Tour revenue & fame</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div><p className="flex items-center gap-2 text-sm text-muted-foreground"><DollarSign className="h-4 w-4" aria-hidden="true" />Reported tour revenue</p><p className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">{totalsLoading ? "Loading…" : totalsError || totalRevenue == null ? "Unavailable" : "$" + totalRevenue.toLocaleString()}</p></div>
              <div><p className="flex items-center gap-2 text-sm text-muted-foreground"><TrendingUp className="h-4 w-4" aria-hidden="true" />Fame earned from tours</p><p className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">{totalsLoading ? "Loading…" : totalsError || totalFame == null ? "Unavailable" : totalFame.toLocaleString()}</p></div>
            </div>
          </details>}
          {loadingPrimaryBand || loadingMyTours ? (
            <div className="flex justify-center py-12" role="status"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : myToursError ? (
            <div role="alert" className="p-4 text-destructive">Your tours could not be loaded. <Button variant="outline" size="sm" onClick={() => void retryMyTours()}>Retry</Button></div>
          ) : !currentBandId ? (<EmptyState icon={Users} title="Join or select a band" description="Select a character with a band to manage its tours." />) : currentTours.length === 0 && upcomingTours.length === 0 && historicTours.length === 0 ? (
            <EmptyState icon={MapPin} title="No tours yet" description="Create your first tour or explore destinations to get started."
              action={<Button disabled={!currentBandId} onClick={() => { setDraftRouteCityIds([]); setWizardOpen(true); }}><Plus className="mr-2 h-4 w-4" />Create Tour</Button>} />
          ) : (
            <>
              {currentTours.length > 0 && <section className="space-y-3" aria-label="Current tours">
                <h2 className="text-lg font-semibold">Current tours ({currentTours.length})</h2>
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">{currentTours.map(tour => <TourCard key={tour.id} tour={tour} />)}</div>
              </section>}
              {upcomingTours.length > 0 && <section className="space-y-3" aria-label="Upcoming tours">
                <h2 className="text-lg font-semibold">Upcoming tours ({upcomingTours.length})</h2>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{upcomingTours.map(tour => <TourCard key={tour.id} tour={tour} />)}</div>
              </section>}
              {historicTours.length > 0 && <details className="rounded-lg border p-4">
                <summary className="cursor-pointer font-semibold">Tour history ({historicTours.length})</summary>
                <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{historicTours.map(tour => <TourCard key={tour.id} tour={tour} />)}</div>
              </details>}
            </>
          )}
          <details className="rounded-lg border p-4">
            <summary className="cursor-pointer font-medium">New to touring? View the guide</summary>
            <div className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5" />
                Getting Started with Tours
              </CardTitle>
              <CardDescription>
                Build your touring empire step by step
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-4 p-4 border rounded-lg">
                <MapIcon className="h-6 w-6 text-primary mt-1" />
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">Plan Your Route</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Select cities and venues for your tour stops
                  </p>
                  <Link to="/travel">
                    <Button variant="outline" size="sm">
                      View Travel System
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 border rounded-lg">
                <Calendar className="h-6 w-6 text-primary mt-1" />
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">Book Venues</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Schedule gigs at venues along your route
                  </p>
                  <Link to="/gigs">
                    <Button variant="outline" size="sm">
                      Book Gigs
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 border rounded-lg">
                <Users className="h-6 w-6 text-primary mt-1" />
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">Assemble Your Crew</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Hire road crew and touring support staff
                  </p>
                  <Link to="/band-crew">
                    <Button variant="outline" size="sm">
                      Manage Crew
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
            </div>
          </details>
        </TabsContent>

        <TabsContent value="explore" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Explore tour destinations</CardTitle>
              <CardDescription>Inspect local fame and venues, then add cities to a new route.</CardDescription>
            </CardHeader>
            <CardContent>
              <WorldAtlas cities={atlasCities} bandId={currentBandId} mode="tour"
                onPlanRoute={ids => { if (!currentBandId) return; setDraftRouteCityIds(ids); setWizardOpen(true); }} />
              <div className="mt-4"><Button disabled={!currentBandId} onClick={() => { setDraftRouteCityIds([]); setWizardOpen(true); }}>Create tour from destinations</Button>{!currentBandId && <p className="mt-2 text-sm text-muted-foreground">Join or select a band to plan a tour.</p>}</div>
            </CardContent>
          </Card>

        {/* Other Bands Tours */}
        <section className="space-y-4" aria-label="Other bands' tours">
          <h2 className="text-lg font-semibold">Other bands on tour</h2>
          {/* Filters */}
          <Card>
            <CardContent className="pt-4">
              <div className="flex flex-wrap gap-4">
                <div className="space-y-1">
                  <label className="text-sm text-muted-foreground">
                    Fame Level
                  </label>
                  <Select
                    value={fameFilter}
                    onValueChange={(v) => {
                      setFameFilter(v);
                      setOtherToursPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Levels</SelectItem>
                      <SelectItem value="local">Local (&lt;1K)</SelectItem>
                      <SelectItem value="regional">Regional (1K-5K)</SelectItem>
                      <SelectItem value="national">
                        National (5K-20K)
                      </SelectItem>
                      <SelectItem value="international">
                        International (20K+)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-sm text-muted-foreground">Genre</label>
                  <Select
                    value={genreFilter}
                    onValueChange={(v) => {
                      setGenreFilter(v);
                      setOtherToursPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Genres</SelectItem>
                      {MUSIC_GENRES.map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {loadingOtherTours ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : otherToursError ? (
            <div role="alert" className="p-4 text-sm text-destructive">Unable to load other tours. <Button variant="outline" size="sm" onClick={() => void retryOtherTours()}>Retry</Button></div>
          ) : otherToursData?.tours.length === 0 ? (
            <EmptyState
              icon={Music}
              title="No Other Tours"
              description="No bands touring right now."
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {otherToursData?.tours.map((tour) => (
                  <TourCard key={tour.id} tour={tour} showBandInfo />
                ))}
              </div>

              {/* Pagination */}
              {otherToursTotalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOtherToursPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous tours page" disabled={otherToursPage === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm text-muted-foreground px-2 sm:px-4">
                    Page {otherToursPage} of {otherToursTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setOtherToursPage((p) =>
                        Math.min(otherToursTotalPages, p + 1),
                      )
                    }
                    aria-label="Next tours page" disabled={otherToursPage === otherToursTotalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
        </TabsContent>

        <TabsContent value="play-together" className="space-y-4">
          {currentBandId
            ? <SupportMarketplacePanel key={currentBandId} bandId={currentBandId} />
            : <EmptyState icon={Users} title="Join or select a band" description="You need a band to advertise availability, review invitations and recruit support acts." />}
        </TabsContent>
      </Tabs>

      {/* Tour Details Dialog */}
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className={uiV2Class ? `${uiV2Class} w-[96vw] max-w-5xl max-h-[90dvh] overflow-hidden p-3 sm:p-5` : "max-w-2xl max-h-[80vh]"}>
          <DialogHeader>
            <DialogTitle className="flex min-w-0 flex-wrap items-center gap-2">
              <MapPin className="h-5 w-5" />
              {selectedTour?.name}
              {selectedTour && getStatusBadge(selectedTour.status)}
            </DialogTitle>
          </DialogHeader>

          {selectedTour && (
            <ScrollArea className={uiV2Class ? "max-h-[72dvh] min-w-0" : "max-h-[60dvh]"}>
              <div className={uiV2Class ? "min-w-0 space-y-3 pr-3" : "space-y-6 pr-4"}>
                {/* New Detail Panel with real stats */}
                {!uiV2Class && <TourDetailPanel tour={selectedTour} showSupportManagement={selectedTour.band_id === currentBandId} />}
                {venuesError && <div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">Tour stops, venues or gig details could not be loaded. <button className="underline" type="button" onClick={() => void retryTourVenues()}>Retry details</button></div>}

                {selectedTour.description && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Description</p>
                    <p className="text-sm">{selectedTour.description}</p>
                  </div>
                )}

                {/* Route Map */}
                {(() => {
                  const routePoints: RoutePoint[] = uiV2Class ? tourVenues.flatMap((tv, index) => {
                    const city = tv.venue?.city;
                    if (!city || !validRouteCoordinates(city.latitude, city.longitude)) return [];
                    return [{cityName:city.name,country:city.country,lat:city.latitude!,lng:city.longitude!,index,status:tv.gig_status || tv.status || "unknown",venueName:tv.venue?.name,dateLabel:calendarDayLabel(tv.date),gigId:tv.gig_id ?? undefined}];
                  }) : tourVenues
                    .filter(
                      (tv) =>
                        tv.venue?.city?.latitude != null &&
                        tv.venue?.city?.longitude != null,
                    )
                    .map((tv, i) => ({
                      cityName: tv.venue!.city!.name,
                      country: tv.venue!.city!.country,
                      lat: tv.venue!.city!.latitude!,
                      lng: tv.venue!.city!.longitude!,
                      index: i,
                      status: tv.gig_status || tv.status || "scheduled",
                    }));
                  return (uiV2Class ? routePoints.length >= 1 : routePoints.length >= 2) ? (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <MapIcon className="h-4 w-4" />
                          Route Map
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {uiV2Class && <p className="mb-2 text-xs text-muted-foreground">Booked city sequence; lines illustrate stop order, not transport directions. {tourVenues.length - routePoints.length > 0 ? `${tourVenues.length - routePoints.length} stops have unavailable coordinates.` : ""}</p>}
                        <TourRouteMap key={uiV2Class ? selectedTour.id : undefined} points={routePoints} />
                      </CardContent>
                    </Card>
                  ) : null;
                })()}

                {/* Tour Dates & Venues */}
                <div className="space-y-3">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    {uiV2Class ? "Booked itinerary" : "Tour Dates & Venues"} ({tourVenues.length} stops)
                  </h3>

                  {loadingVenues ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : venuesError ? (
                    <div role="alert" className="text-sm text-destructive">Unable to load scheduled tour stops. <Button size="sm" variant="outline" onClick={() => void retryTourVenues()}>Retry</Button></div>
                  ) : tourVenues.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">
                      No venue dates scheduled for this tour yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {tourVenues.map((tv: TourVenue, index: number) => {
                        const ticketsSold =
                          tv.gig_id ? tv.gig_tickets_sold : tv.tickets_sold;
                        const revenue = tv.gig_revenue;
                        const isCompleted = tv.gig_status === "completed";

                        const gap = index > 0 ? itineraryGapDays(tourVenues[index - 1].date, tv.date) : null;
                        return (
                          <div key={tv.id} className="space-y-1">
                            {uiV2Class && gap != null && gap > 0 && <p className="px-2 text-xs text-muted-foreground">{gap} intervening calendar day{gap === 1 ? "" : "s"} without a listed show · see Tour HQ and travel plans for confirmed activities.</p>}
                          <div
                            className={uiV2Class ? "rm-game-panel flex min-w-0 flex-col gap-2 rounded-md border bg-card p-2 sm:flex-row sm:items-center sm:justify-between" : "flex min-w-0 flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between"}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-medium shrink-0">
                                {index + 1}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="min-w-0 font-medium text-sm [overflow-wrap:anywhere]">
                                    {tv.venue?.name || "Unknown Venue"}
                                  </p>
                                  {isCompleted &&
                                    tv.overall_rating !== null && (
                                      <Badge
                                        variant="outline"
                                        className="text-[10px] flex items-center gap-0.5 shrink-0"
                                      >
                                        <Star className="h-2.5 w-2.5 fill-yellow-500 text-yellow-500" />
                                        {tv.overall_rating.toFixed(1)}
                                      </Badge>
                                    )}
                                  {tv.gig_status && (
                                    <Badge
                                      variant={
                                        tv.gig_status === "completed"
                                          ? "default"
                                          : tv.gig_status === "scheduled"
                                            ? "secondary"
                                            : tv.gig_status === "in_progress"
                                              ? "default"
                                              : "outline"
                                      }
                                      className="text-[10px] shrink-0"
                                    >
                                      {tv.gig_status === "processing_outcome" ? "Processing results" : tv.gig_status.replaceAll("_", " ")}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {tv.venue?.city?.name},{" "}
                                  {tv.venue?.city?.country} •{" "}
                                  {uiV2Class ? calendarDayLabel(tv.date) : format(new Date(tv.date), "MMM d, yyyy")}
                                </p>
                                {tv.setlist_name && (
                                  <p className="text-xs text-primary flex items-center gap-1 mt-0.5">
                                    <ListMusic className="h-3 w-3" />
                                    {tv.setlist_name}
                                  </p>
                                )}
                                {isCompleted && tv.performance_grade && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    Grade: {tv.performance_grade}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 sm:block sm:shrink-0 sm:border-0 sm:pt-0 sm:text-right sm:ml-2">
                              <div className="flex items-center gap-1 text-xs">
                                <Ticket className="h-3 w-3" />
                                <span>
                                  {ticketsSold?.toLocaleString() ?? "—"}/
                                  {tv.venue?.capacity?.toLocaleString() || "?"}
                                </span>
                              </div>
                              <p className="text-sm font-bold tabular-nums text-green-500 [overflow-wrap:anywhere]">
                                {revenue == null ? "Revenue pending" : `${uiV2Class ? "Recorded ticket revenue: " : ""}${revenue.toLocaleString()}`}
                              </p>
                              {uiV2Class && tv.gig_id && selectedTour.band_id === currentBandId && <Button asChild size="sm" variant="outline"><Link to={`/gigs/perform/${tv.gig_id}`}>Gig details</Link></Button>}
                            </div>
                          </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {uiV2Class && <TourDetailPanel tour={selectedTour} showSupportManagement={selectedTour.band_id === currentBandId} />}

                {/* Management actions */}
                {selectedTour.band_id === currentBandId &&
                  selectedTour.status !== "completed" &&
                  selectedTour.status !== "cancelled" && (
                    <div className="space-y-2 pt-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Tour Management
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                          syncMemberTravel.mutate(selectedTour.id)
                        }
                        disabled={syncMemberTravel.isPending}
                      >
                        {syncMemberTravel.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <Users className="h-4 w-4 mr-2" />
                        )}
                        Add Travel for New Members
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                          regenerateTravelLegs.mutate(selectedTour.id)
                        }
                        disabled={regenerateTravelLegs.isPending}
                      >
                        {regenerateTravelLegs.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <MapIcon className="h-4 w-4 mr-2" />
                        )}
                        Regenerate Travel Schedule
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                          profileId && catchUp.mutate({ tourId: selectedTour.id, profileId })
                        }
                        disabled={catchUp.isPending || !profileId}
                      >
                        {catchUp.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <Plus className="h-4 w-4 mr-2" />
                        )}
                        Catch Up to Tour (£1,500 charter)
                      </Button>

                      {primaryBand?.role === "leader" && <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="w-full"
                          >
                            <XCircle className="h-4 w-4 mr-2" />
                            Cancel Tour
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Cancel Tour?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will cancel {selectedTour.name}. Future gigs and travel will be cancelled. Completed shows and tour history will remain visible.
                              Any applicable cancellation refund is calculated by the server using the booking date and tour rules. Review the result before making new bookings.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep Tour</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() =>
                                cancelTour.mutate(selectedTour.id, { onSuccess: () => { setDetailsOpen(false); setSelectedTour(null); } })
                              }
                              disabled={cancelTour.isPending}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              {cancelTour.isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                              ) : (
                                <XCircle className="h-4 w-4 mr-2" />
                              )}
                              Yes, Cancel Tour
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>}
                    </div>
                  )}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      {shareMoment && <AvatarShareStudio moment={shareMoment} open={true} onOpenChange={(next) => { if (!next) setShareMoment(null); }} />}

      {/* Tour Creation Wizard */}
      <Dialog open={wizardOpen} onOpenChange={open => { setWizardOpen(open); if (!open) setDraftRouteCityIds([]); }}>
        <DialogContent className={uiV2Class ? `${uiV2Class} w-[96vw] max-w-4xl max-h-[90dvh] overflow-y-auto p-3 sm:p-5` : "max-w-4xl max-h-[90vh] overflow-y-auto"}>
          <DialogHeader>
            <DialogTitle>
              Create New Tour - {primaryBand?.bands?.name}
            </DialogTitle>
          </DialogHeader>
          {!currentBandId && <p role="alert" className="text-sm text-muted-foreground">Select or join a band to plan a tour.</p>}
          {currentBandId && (
            <TourWizard
              bandId={currentBandId}
              initialRouteCityIds={draftRouteCityIds}
              onComplete={() => setWizardOpen(false)}
              onCancel={() => setWizardOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </FMPageScaffold>
  );
};

export default TourManager;
