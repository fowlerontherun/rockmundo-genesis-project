import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { worldNumber } from "@/components/world/worldPresentation";
import { WorldDiscoveryNav } from "@/components/world/WorldDiscoveryNav";
import { CityArtwork } from "@/components/game-art/CityArtwork";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  MapPin,
  Building2,
  Train,
  Plane,
  Music,
  Sparkles,
  Loader2,
  Globe,
  Users,
} from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  fetchWorldEnvironmentSnapshot,
  fetchCityEnvironmentDetails,
  normalizeNightClubRecord,
  type City as CityRecord,
  type CityEnvironmentDetails,
  type CityNightClub,
} from "@/utils/worldEnvironment";
import { supabase } from "@/integrations/supabase/client";
import { CityDistrictsSection } from "@/components/city/CityDistrictsSection";
import { CityStudiosSection } from "@/components/city/CityStudiosSection";
import { CityNightClubsSection } from "@/components/city/CityNightClubsSection";
import { CityTransportSection } from "@/components/city/CityTransportSection";
import { CityMusicSceneCard } from "@/components/city/CityMusicSceneCard";
import { CityCostBreakdown } from "@/components/city/CityCostBreakdown";
import { CityGovernanceSection } from "@/components/city/CityGovernanceSection";
import { PresenceDirectoryPanel } from "@/components/presence/PresenceDirectoryPanel";

type CityRouteParams = {
  cityId?: string;
};

interface TransportRoute {
  id: string;
  transport_type: string;
  duration_hours: number;
  base_cost: number;
  comfort_rating: number;
  frequency: string | null;
  to_city: { name: string; country: string } | null;
  from_city: { name: string; country: string } | null;
}

interface CityContentProps {
  city: CityRecord | null;
  details: CityEnvironmentDetails | null;
  detailsLoading: boolean;
  loading: boolean;
  error: string | null;
  detailsError: string | null;
  onRetry: () => void;
  districts: any[];
  studios: any[];
  playerCount: number;
  nightClubs: CityNightClub[];
  transportRoutes: TransportRoute[];
  venueCount: number;
  unavailableSections?: readonly string[];
}

export interface CityPageLoadResult {
  city: CityRecord;
  details: CityEnvironmentDetails | null;
  detailsError: string | null;
}

export const CITY_NOT_FOUND_ERROR = "CITY_NOT_FOUND";

export const loadCityPageData = async (
  cityId: string,
): Promise<CityPageLoadResult> => {
  const snapshot = await fetchWorldEnvironmentSnapshot();
  const matchedCity = snapshot.cities.find((entry) => entry.id === cityId);

  if (!matchedCity) {
    throw new Error(CITY_NOT_FOUND_ERROR);
  }

  let details: CityEnvironmentDetails | null = null;
  let detailsError: string | null = null;

  try {
    details = await fetchCityEnvironmentDetails(matchedCity.id, {
      cityName: matchedCity.name,
      country: matchedCity.country,
    });
  } catch (error) {
    console.error(
      `Failed to load city environment details for ${matchedCity.name}`,
      error,
    );
    // Only show error for critical failures, not optional metadata
    detailsError = null;
  }

  return {
    city: matchedCity,
    details,
    detailsError,
  };
};

export const CityContent = ({
  city,
  details,
  detailsLoading,
  loading,
  error,
  detailsError,
  onRetry,
  districts,
  studios,
  playerCount,
  nightClubs,
  transportRoutes,
  venueCount,
  rehearsalRooms = [],
  unavailableSections = [],
}: CityContentProps & { rehearsalRooms?: any[] }) => {
  const culturalEvents = useMemo(
    () =>
      (city?.cultural_events ?? []).filter(
        (event) => typeof event === "string" && event.trim().length > 0,
      ),
    [city?.cultural_events],
  );

  const metadata = details?.metadata ?? null;

  const summary = useMemo(() => {
    if (metadata?.summary && metadata.summary.trim().length > 0) {
      return metadata.summary;
    }

    if (city?.profileDescription && city.profileDescription.trim().length > 0) {
      return city.profileDescription;
    }

    if (city?.description && city.description.trim().length > 0) {
      return city.description;
    }

    if (uiV2Class) return `${city?.name ?? "City"} · ${city?.country ?? "Country unavailable"}`;
    return `Welcome to ${city?.name ?? "this city"} - a vibrant destination for musicians with ${city?.music_scene ?? 0}% music scene rating.`;
  }, [
    metadata?.summary,
    city?.profileDescription,
    city?.description,
    city?.name,
    city?.music_scene,
  ]);

  const famousResident =
    metadata?.famousResident ?? city?.famousResident ?? null;
  const signatureSound = metadata?.signatureSound ?? null;

  if (loading) {
    return (
      <FMPageScaffold
        title="City"
        icon={MapPin}
        backTo="/cities"
        backLabel="Cities"
      >
        <div className="flex min-h-[40vh] w-full items-center justify-center">
          <div className="flex items-center gap-3 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Loading city insights...</span>
          </div>
        </div>
      </FMPageScaffold>
    );
  }

  if (error || !city) {
    return (
      <FMPageScaffold
        title="City unavailable"
        icon={MapPin}
        backTo="/cities"
        backLabel="Cities"
      >
        <div className="mx-auto flex max-w-xl flex-col gap-4">
          <Alert variant="destructive">
            <AlertTitle>City unavailable</AlertTitle>
            <AlertDescription>
              {error ?? "We couldn't find the requested city."}
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-3">
            {city && (
              <Button variant="outline" asChild>
                <Link to={`/cities/${city.id}/scene-challenges`}>🎸 City Scene Challenges</Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link to="/cities">Back to cities</Link>
            </Button>
            <Button onClick={onRetry}>Try again</Button>
          </div>
        </div>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={city.name}
      subtitle={summary}
      icon={MapPin}
      backTo="/cities"
      backLabel="Cities"
      headerActions={
        <Button size="sm" asChild>
          <Link to={`/travel?destination=${city.id}`}>✈️ Travel here</Link>
        </Button>
      }
    >
      <WorldDiscoveryNav current="cities" />
      <header className={uiV2Class ? "dark text-foreground relative rounded-lg border border-border/60 p-4 overflow-hidden" : "dark text-foreground relative rounded-xl border border-border/60 p-6 overflow-hidden"}>
        <CityArtwork cityId={city.id} />
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between relative z-10">
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-sm tracking-wide">
                  City Overview
                </Badge>
              </div>
              <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  {city.name}
                </h1>
                <p className="text-muted-foreground md:text-base max-w-2xl">
                  {summary}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="flex items-center gap-1">
                <Globe className="h-3 w-3" />
                {city.country}
              </Badge>
              {playerCount > 0 && (!uiV2Class || (!detailsLoading && !unavailableSections.includes("players"))) && (
                <Badge
                  variant="outline"
                  className="bg-primary/10 text-primary flex items-center gap-1"
                >
                  <Users className="h-3 w-3" />
                  {playerCount} {uiV2Class ? "visible character records" : playerCount === 1 ? "player" : "players"}{!uiV2Class ? " here" : ""}
                </Badge>
              )}
              {signatureSound && (
                <Badge
                  variant="outline"
                  className="bg-primary/5 text-primary flex items-center gap-1"
                >
                  <Music className="h-3 w-3" />
                  {signatureSound}
                </Badge>
              )}
            </div>

            {famousResident && (
              <p className="text-sm text-muted-foreground">
                Famous resident:{" "}
                <span className="font-medium text-foreground">
                  {famousResident}
                </span>
              </p>
            )}

            {detailsLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Fetching extended city data...
              </div>
            )}
          </div>

          <div className="flex flex-col items-stretch gap-3 min-w-[200px]">
            <Button asChild>
              <Link to={`/travel?destination=${city.id}`}>✈️ Travel here</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/cities">Back to cities</Link>
            </Button>
            <div className="rounded-md border border-border/60 bg-background/80 p-3 text-sm">
              <div className="font-medium text-foreground mb-2">
                Quick Stats
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs tracking-wide text-muted-foreground">
                    Population
                  </div>
                  <div className="font-semibold">
                    {uiV2Class ? worldNumber(city.population) : `${(city.population / 1_000_000).toFixed(1)}M`}
                  </div>
                </div>
                <div>
                  <div className="text-xs tracking-wide text-muted-foreground">
                    Music Scene
                  </div>
                  <div className="font-semibold text-primary">
                    {uiV2Class ? worldNumber(city.music_scene,"%") : `${city.music_scene}%`}
                  </div>
                </div>
                <div>
                  <div className="text-xs tracking-wide text-muted-foreground">
                    Cost of Living
                  </div>
                  <div className="font-semibold">{uiV2Class ? worldNumber(city.cost_of_living,"%") : `${city.cost_of_living}%`}</div>
                </div>
                <div>
                  <div className="text-xs tracking-wide text-muted-foreground">
                    Local Bonus
                  </div>
                  <div className="font-semibold text-green-600">
                    {Number.isFinite(city.local_bonus)
                      ? `+${city.local_bonus}%`
                      : "—"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {uiV2Class && <nav aria-label="City services and world directories" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[{label:"Venues in this city",to:`/venues?cityId=${encodeURIComponent(city.id)}`},{label:"Companies in this city",to:`/world-companies?cityId=${encodeURIComponent(city.id)}`},{label:"Plan travel here",to:`/travel?destination=${encodeURIComponent(city.id)}`},{label:"Housing",to:"/housing"},{label:"Education",to:"/education"},{label:"Shop",to:"/shop"},{label:"City Scene",to:`/cities/${city.id}/scene-challenges`},{label:"World news",to:"/todays-news"},{label:"Festival directory",to:"/world/festivals"},{label:"World leaderboards",to:"/band-rankings"},{label:"City election",to:`/cities/${city.id}/election`},{label:"World treasuries",to:"/cities/treasury"}].map(link => <Link key={link.to} to={link.to} className="rounded-md border bg-card p-2 text-sm font-medium hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">{link.label} ›</Link>)}</nav>}
      <PresenceDirectoryPanel cityId={city.id} title={`${city.name} live population`} />
      {uiV2Class && detailsLoading && <p role="status" className="rounded border bg-card p-3 text-sm">Loading local directories and recorded counts…</p>}
      {uiV2Class && !detailsLoading && unavailableSections.length > 0 && <div role="alert" className="flex flex-wrap items-center gap-2 rounded border p-3 text-sm">Some city information is unavailable: {unavailableSections.join(", ")}. <Button size="sm" variant="outline" onClick={onRetry}>Retry city information</Button></div>}

      {/* Music Scene & Cost Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <CityMusicSceneCard
          musicScene={city.music_scene}
          dominantGenre={city.dominant_genre}
          localBonus={city.local_bonus}
          venueCount={venueCount}
          playerCount={playerCount}
          venueCountAvailable={!detailsLoading && !unavailableSections.includes("venues")}
          playerCountAvailable={!detailsLoading && !unavailableSections.includes("players")}
        />
        <CityCostBreakdown
          costOfLiving={city.cost_of_living}
          cityName={city.name}
        />
        {(!uiV2Class || (!detailsLoading && !unavailableSections.includes("transport"))) ? <CityTransportSection routes={transportRoutes} cityName={city.name} /> : <Card><CardContent className="p-3 text-sm text-muted-foreground">Transport routes {detailsLoading ? "loading…" : "unavailable"}</CardContent></Card>}
      </div>

      {/* City Governance - Mayor & Elections */}
      <CityGovernanceSection cityId={city.id} cityName={city.name} />

      {/* Districts */}
      {(!uiV2Class || (!detailsLoading && !unavailableSections.includes("districts"))) && <CityDistrictsSection districts={districts} />}

      {/* Studios, Night Clubs, Festivals */}
      <div className="grid gap-6 lg:grid-cols-2">
        {(!uiV2Class || (!detailsLoading && !unavailableSections.includes("studios"))) && <CityStudiosSection studios={studios} />}
        {(!uiV2Class || (!detailsLoading && !unavailableSections.includes("nightclubs"))) && <CityNightClubsSection nightClubs={nightClubs} />}

        {uiV2Class && !detailsLoading && !unavailableSections.includes("rehearsals") && <Card><CardHeader className="p-3 pb-1"><CardTitle className="text-base">Rehearsal rooms</CardTitle></CardHeader><CardContent className="p-3"><ul className="divide-y text-sm">{rehearsalRooms.map(room => <li key={room.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{room.name}</span><span>Quality: {worldNumber(room.quality_rating,"/100")}</span></li>)}</ul>{!rehearsalRooms.length && <p className="text-sm text-muted-foreground">No rooms returned for this city.</p>}<Button asChild variant="outline" size="sm" className="mt-2"><Link to="/rehearsals">Open rehearsal booking</Link></Button></CardContent></Card>}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {uiV2Class ? "Catalogued festivals & cultural events" : "Festival Circuit & Cultural Events"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {culturalEvents.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {culturalEvents.map((event) => (
                  <div
                    key={`${city.id}-event-${event}`}
                    className="flex flex-col justify-between rounded-lg border border-border/60 p-4 hover:border-primary/50 transition-colors"
                  >
                    <div className="space-y-2">
                      <h3 className="text-base font-semibold leading-snug">
                        {event}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Plan your tour routing to align with this signature
                        moment in {city.name}.
                      </p>
                    </div>
                    <div className="pt-4 text-xs text-muted-foreground">
                      {uiV2Class ? "Catalogued event · check the festival directory for confirmed dates" : <>Opportunity index: {city.music_scene}% | Local bonus +{city.local_bonus}%</>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
                No festivals or cultural events have been cataloged for this
                city yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </FMPageScaffold>
  );
};

export default function City() {
  const { cityId } = useParams<CityRouteParams>();
  const [city, setCity] = useState<CityRecord | null>(null);
  const [details, setDetails] = useState<CityEnvironmentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [districts, setDistricts] = useState<any[]>([]);
  const [studios, setStudios] = useState<any[]>([]);
  const [playerCount, setPlayerCount] = useState<number>(0);
  const [nightClubs, setNightClubs] = useState<CityNightClub[]>([]);
  const [rehearsalRooms, setRehearsalRooms] = useState<any[]>([]);
  const [transportRoutes, setTransportRoutes] = useState<TransportRoute[]>([]);
  const [venueCount, setVenueCount] = useState<number>(0);
  const [unavailableSections, setUnavailableSections] = useState<string[]>([]);
  const requestGeneration = useRef(0);

  const loadCity = useCallback(
    async (options: { signal?: { cancelled: boolean } } = {}) => {
      if (!cityId) {
        return;
      }

      const generation = ++requestGeneration.current;
      const isCancelled = () => !!options.signal?.cancelled || (Boolean(uiV2Class) && generation !== requestGeneration.current);
      if (uiV2Class) { setDistricts([]); setStudios([]); setRehearsalRooms([]); setPlayerCount(0); setVenueCount(0); setUnavailableSections([]); }
      setLoading(true);
      setCity(null);
      setDetails(null);
      setError(null);
      setDetailsError(null);
      setDetailsLoading(false);
      setNightClubs([]);
      setTransportRoutes([]);

      try {
        const snapshot = await fetchWorldEnvironmentSnapshot();
        if (isCancelled()) {
          return;
        }

        const matchedCity = snapshot.cities.find(
          (entry) => entry.id === cityId,
        );
        if (!matchedCity) {
          if (!isCancelled()) {
            setError("We couldn't find that city.");
            setLoading(false);
            setDetailsLoading(false);
          }
          return;
        }

        if (isCancelled()) {
          return;
        }

        setCity(matchedCity);
        setLoading(false);
        setDetailsLoading(true);

        // Load all city data in parallel - use matchedCity.id for all queries
        const [
          districtsResult,
          studiosResult,
          nightClubsResult,
          rehearsalRoomsResult,
          playerCountResult,
          transportResult,
          venueCountResult,
          cityDetails,
        ] = await Promise.allSettled([
          supabase
            .from("city_districts")
            .select("*")
            .eq("city_id", matchedCity.id)
            .order("name"),
          supabase
            .from("city_studios")
            .select("*, district:city_districts(name)")
            .eq("city_id", matchedCity.id)
            .order("quality_rating", { ascending: false }),
          supabase
            .from("city_night_clubs")
            .select("*")
            .eq("city_id", matchedCity.id)
            .order("quality_level", { ascending: false }),
          supabase
            .from("rehearsal_rooms")
            .select("*, city:cities(name)")
            .eq("city_id", matchedCity.id)
            .order("quality_rating", { ascending: false }),
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("current_city_id", matchedCity.id),
          supabase
            .from("city_transport_routes")
            .select(
              "*, from_city:cities!city_transport_routes_from_city_id_fkey(name, country), to_city:cities!city_transport_routes_to_city_id_fkey(name, country)",
            )
            .eq("from_city_id", matchedCity.id)
            .order("duration_hours", { ascending: true }),
          supabase
            .from("venues")
            .select("id", { count: "exact", head: true })
            .eq("city_id", matchedCity.id),
          fetchCityEnvironmentDetails(matchedCity.id, {
            cityName: matchedCity.name,
            country: matchedCity.country,
          }),
        ]);

        if (!isCancelled()) {
          if (uiV2Class) {
            const failed = (result: PromiseSettledResult<{error?: unknown; data?: unknown; count?: number | null}>, count = false) => result.status === "rejected" || !!result.value.error || (count ? typeof result.value.count !== "number" : result.value.data == null);
            setUnavailableSections([["districts",failed(districtsResult)],["studios",failed(studiosResult)],["nightclubs",failed(nightClubsResult)],["rehearsals",failed(rehearsalRoomsResult)],["players",failed(playerCountResult,true)],["transport",failed(transportResult)],["venues",failed(venueCountResult,true)]].filter(([,bad]) => bad).map(([name]) => String(name)));
          }
          if (
            districtsResult.status === "fulfilled" &&
            districtsResult.value.data
          ) {
            setDistricts(districtsResult.value.data);
          }

          if (
            studiosResult.status === "fulfilled" &&
            studiosResult.value.data
          ) {
            setStudios(studiosResult.value.data);
          }

          if (
            nightClubsResult.status === "fulfilled" &&
            nightClubsResult.value.data
          ) {
            setNightClubs(
              nightClubsResult.value.data.map((row) =>
                normalizeNightClubRecord(
                  row as unknown as Record<string, unknown>,
                ),
              ),
            );
          }

          if (
            rehearsalRoomsResult.status === "fulfilled" &&
            rehearsalRoomsResult.value.data
          ) {
            setRehearsalRooms(rehearsalRoomsResult.value.data);
          }

          if (
            playerCountResult.status === "fulfilled" &&
            playerCountResult.value.count !== null
          ) {
            setPlayerCount(playerCountResult.value.count);
          }

          if (
            transportResult.status === "fulfilled" &&
            transportResult.value.data
          ) {
            setTransportRoutes(transportResult.value.data as TransportRoute[]);
          }

          if (
            venueCountResult.status === "fulfilled" &&
            venueCountResult.value.count !== null
          ) {
            setVenueCount(venueCountResult.value.count);
          }

          if (cityDetails.status === "fulfilled") {
            setDetails(cityDetails.value);
            // Only override night clubs if we didn't get them from DB
            if (
              nightClubsResult.status === "rejected" &&
              cityDetails.value.nightClubs
            ) {
              setNightClubs(cityDetails.value.nightClubs ?? []);
            }
          } else if (cityDetails.status === "rejected") {
            console.error(
              `Failed to load city environment details for ${matchedCity.name}`,
              cityDetails.reason,
            );
            // Don't show error banner for optional metadata failures
            setDetailsError(null);
            if (nightClubsResult.status === "rejected") {
              setNightClubs([]);
            }
          }

          setDetailsLoading(false);
        }
      } catch (snapshotError) {
        if (!isCancelled()) {
          console.error("Failed to load city information", snapshotError);
          setError("Unable to load this city right now. Please try again.");
          setLoading(false);
          setDetailsLoading(false);
        }
      }
    },
    [cityId],
  );

  useEffect(() => {
    if (!cityId) {
      return;
    }

    const signal = { cancelled: false };
    void loadCity({ signal });

    return () => {
      signal.cancelled = true;
      if (uiV2Class) requestGeneration.current += 1;
    };
  }, [cityId, loadCity]);

  if (!cityId) {
    return <Navigate to="/cities" replace />;
  }

  return (
    <CityContent
      city={city}
      details={details}
      detailsLoading={detailsLoading}
      loading={loading || Boolean(uiV2Class && city && city.id !== cityId)}
      error={error}
      detailsError={detailsError}
      onRetry={loadCity}
      districts={districts}
      studios={studios}
      playerCount={playerCount}
      nightClubs={nightClubs}
      rehearsalRooms={rehearsalRooms}
      transportRoutes={transportRoutes}
      venueCount={venueCount}
      unavailableSections={unavailableSections}
    />
  );
}
