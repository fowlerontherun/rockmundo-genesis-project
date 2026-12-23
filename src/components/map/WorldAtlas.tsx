import "@/components/fm/ui-v2.css";
import { atlasRouteCoordinates, hasAtlasCoordinates } from "./atlasRoute";
import { uiV2Class } from "@/config/uiV2";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import InteractiveWorldMap from "@/components/map/InteractiveWorldMap";
import { TourRouteMap, type RoutePoint } from "@/components/tours/TourRouteMap";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { WorldSceneCity } from "@/features/city-scene-challenges/worldSceneStatus";

export interface AtlasCity {
  id: string;
  name: string;
  country: string;
  dominant_genre?: string;
  latitude?: number | null;
  longitude?: number | null;
}
interface WorldAtlasProps {
  cities: AtlasCity[];
  currentCityId?: string | null;
  bandId?: string | null;
  mode?: "explore" | "fame" | "tour" | "scene";
  sceneStatusByCity?: Record<string, WorldSceneCity>;
  onCitySelect?: (cityId: string) => void;
  onPlanRoute?: (cityIds: string[]) => void;
}

const EMPTY_FAME_VALUES: Record<string, number> = {};
const EMPTY_WORLD_SCENES: Record<string, WorldSceneCity> = {};

/** A shared city selection surface. Travel booking remains with the authoritative travel/tour flows. */
export default function WorldAtlas({ cities, currentCityId, bandId, mode = "explore", sceneStatusByCity = EMPTY_WORLD_SCENES, onCitySelect, onPlanRoute }: WorldAtlasProps) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playedFilter, setPlayedFilter] = useState<"all" | "played" | "unplayed">("all");
  const [plannedStops, setPlannedStops] = useState<string[]>([]);
  const { data: cityFans = [], isError: fameError, isPending: fameLoading, refetch: retryFame } = useQuery({
    queryKey: ["atlas-city-fame", bandId],
    enabled: !!bandId,
    queryFn: async () => {
      const { data, error } = await supabase.from("band_city_fans")
        .select("city_id, city_name, city_fame, total_fans, gigs_in_city")
        .eq("band_id", bandId!);
      if (error) throw error;
      return data ?? [];
    },
  });
  const fame = useMemo(() => new Map(cityFans.map(row => [row.city_id, row])), [cityFans]);
  const fameUnavailable = Boolean(bandId && (fameError || fameLoading));
  const hasPlayed = useCallback((cityId: string) => (fame.get(cityId)?.gigs_in_city ?? 0) > 0, [fame]);
  const filtered = useMemo(() => cities.filter(city =>
    (fameUnavailable || playedFilter === "all" || (playedFilter === "played" ? hasPlayed(city.id) : !hasPlayed(city.id))) &&
    `${city.name} ${city.country}`.toLowerCase().includes(search.trim().toLowerCase())
  ), [cities, search, playedFilter, hasPlayed, fameUnavailable]);
  // Hidden/filtered cities must not remain actionable in the details panel.
  const selected = filtered.find(city => city.id === selectedId);
  const cityIndex = useMemo(() => new Map(cities.map(city => [city.id, city])), [cities]);
  const routePoints = useMemo<RoutePoint[]>(() =>
    atlasRouteCoordinates(cities, plannedStops).map(([lng, lat], index) => {
      const city = cityIndex.get(plannedStops[index])!;
      return { cityName: city.name, country: city.country, lat, lng, index, status: "scheduled" };
    }), [cities, plannedStops, cityIndex]);
  const selectedFame = selected ? fame.get(selected.id) : null;
  const selectedScene = selected ? sceneStatusByCity[selected.id] : undefined;
  const sceneValues = useMemo(() => Object.fromEntries(Object.entries(sceneStatusByCity)
    .map(([cityId, record]) => [cityId, record.confirmed_stage])), [sceneStatusByCity]);
  const cityFameValues = useMemo(() => Object.fromEntries(cityFans.map(row => [row.city_id, row.city_fame ?? 0])), [cityFans]);
  const choose = (id: string) => {
    setSelectedId(id);
    onCitySelect?.(id);
  };
  return (
    <div className={uiV2Class ? "space-y-3 min-w-0" : "space-y-4"}>
      {fameError && <div role="alert" className="rounded border border-destructive/40 p-3 text-sm">
        City fame and gig history could not be loaded. Played/unplayed filters are suspended.
        <Button size="sm" variant="outline" className="ml-2" onClick={() => void retryFame()}>Retry fame</Button>
      </div>}
      <div className="flex flex-wrap gap-2 items-center">
        <Input aria-label="Search cities or countries" placeholder="Search cities or countries" value={search}
          onChange={event => setSearch(event.target.value)} className="max-w-sm" />
        {bandId && <div className="flex flex-wrap gap-1" role="group" aria-label="Filter cities by gig history">
          <Button size="sm" variant={playedFilter === "all" ? "default" : "outline"} onClick={() => setPlayedFilter("all")}>All cities</Button>
          <Button size="sm" disabled={fameUnavailable} variant={playedFilter === "played" ? "default" : "outline"} onClick={() => setPlayedFilter("played")}>Played</Button>
          <Button size="sm" disabled={fameUnavailable} variant={playedFilter === "unplayed" ? "default" : "outline"} onClick={() => setPlayedFilter("unplayed")}>Not played</Button>
        </div>}
        <Badge variant="secondary">{filtered.length} cities</Badge>
        {uiV2Class && search && <Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button>}
      </div>
      {mode === "tour" && plannedStops.length > 0 && <section className="rounded-lg border p-3 space-y-3" aria-label="Draft tour route">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">Draft route preview ({plannedStops.length} stops)</h3>
          <Button size="sm" variant="outline" onClick={() => setPlannedStops([])}>Clear route</Button>
        </div>
        <p className="text-xs text-muted-foreground">Preview only. Stops are not booked; confirm cities, dates and venues in the tour planner.</p>
        <ol className="flex flex-wrap gap-2 text-sm">
          {plannedStops.map((id, index) => {
            const city = cityIndex.get(id);
            return <li key={id} className="rounded bg-muted px-2 py-1">
              {index + 1}. {city?.name ?? "Unavailable city"}
              {!hasAtlasCoordinates(city) && <span className="ml-1 font-semibold text-destructive">Coordinates unavailable</span>}
              <button type="button" className="ml-2 underline" aria-label={`Remove ${city?.name ?? "unavailable city"} from route`}
                onClick={() => setPlannedStops(stops => stops.filter(stop => stop !== id))}>Remove</button>
            </li>;
          })}
        </ol>
        {routePoints.length > 0 && <TourRouteMap points={routePoints} />}
        {routePoints.length !== plannedStops.length && <p role="alert" className="text-sm text-destructive">One or more stops have missing or invalid map coordinates. Remove those stops before continuing.</p>}
        {onPlanRoute && <Button disabled={routePoints.length !== plannedStops.length} onClick={() => onPlanRoute(plannedStops)}>Continue in tour planner</Button>}
      </section>}
      <div className={uiV2Class ? "grid gap-2 lg:grid-cols-[minmax(0,1fr)_300px]" : "grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]"}>
        <div className={uiV2Class ? "h-[340px] md:h-[560px] min-w-0 overflow-hidden rounded-lg border" : "h-[420px] md:h-[600px] min-w-0 overflow-hidden rounded-lg border"}>
          <InteractiveWorldMap cities={filtered} currentCityId={currentCityId}
            routeCityIds={plannedStops} routeCities={cities} onCityClick={choose}
            cityValues={mode === "scene" ? sceneValues : fameUnavailable ? EMPTY_FAME_VALUES : cityFameValues}
            valueMode={mode === "scene" ? "scene" : mode === "fame" && !fameUnavailable ? "fame" : "default"} />
        </div>
        <aside className="rounded-lg border p-3 space-y-3" aria-label="Map city details">
          <h3 className="font-semibold">{selected ? selected.name : "Choose a city"}</h3>
          {selected ? <>
            <p className="text-sm text-muted-foreground">{selected.country}</p>
            {uiV2Class && currentCityId === selected.id && <Badge variant="outline">Current location</Badge>}
            {selected.dominant_genre && <p className="text-sm">Music scene: {selected.dominant_genre}</p>}
            {mode === "scene" && <div className="rounded-lg border border-violet-400/25 bg-violet-500/5 p-3 text-sm space-y-2">
              <p className="font-semibold">City Music Scene</p>
              {selectedScene ? <>
                <p>{selectedScene.confirmed_stage}% mural confirmed · {selectedScene.cadence} campaign</p>
                <p className="text-xs text-muted-foreground">Ends {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(selectedScene.ends_at))} UTC</p>
                <p className="text-xs text-muted-foreground">Only persisted mural unlocks appear; a 0% stage does not mean no player activity.</p>
                <Button asChild size="sm" variant="secondary"><Link to={`/cities/${encodeURIComponent(selected.id)}/scene-challenges`}>Open City Scene</Link></Button>
              </> : <p className="text-xs text-muted-foreground">No active verified weekly or monthly campaign is currently reported for this city.</p>}
            </div>}
            {bandId && !fameUnavailable && <div className="text-sm space-y-1">
              <p>Local fame: {(selectedFame?.city_fame ?? 0).toLocaleString()}</p>
              <p>Fans: {(selectedFame?.total_fans ?? 0).toLocaleString()}</p>
              <p>Previous gigs: {selectedFame?.gigs_in_city ?? 0}</p>
              {mode === "fame" && <p className="text-xs text-muted-foreground">Pin colour and size represent relative local fame: cool/small = low, warm/large = high.</p>}
              <p>{hasPlayed(selected.id) ? "Played before" : "Not played yet"}</p>
            </div>}
            <div className="flex flex-wrap gap-2">
              {mode === "tour" && <Button size="sm" variant="secondary"
                disabled={plannedStops.includes(selected.id) || selected.latitude == null || selected.longitude == null ||
                  !Number.isFinite(selected.latitude) || !Number.isFinite(selected.longitude) ||
                  Math.abs(selected.latitude) > 90 || Math.abs(selected.longitude) > 180}
                onClick={() => setPlannedStops(stops => [...stops, selected.id])}>Add to route preview</Button>}
              <Button asChild size="sm" variant="outline"><Link to={`/cities/${encodeURIComponent(selected.id)}`}>City details</Link></Button>
              <Button asChild size="sm" variant="secondary"><Link to={`/gig-booking?cityId=${encodeURIComponent(selected.id)}&city=${encodeURIComponent(selected.name)}&country=${encodeURIComponent(selected.country)}`}>Book show</Link></Button>
              {mode !== "tour" && <Button asChild size="sm"><Link to={`/tour-manager?cityId=${encodeURIComponent(selected.id)}`}>Add tour leg</Link></Button>}
              <Button asChild size="sm"><Link to={uiV2Class ? `/travel?destination=${encodeURIComponent(selected.id)}` : "/travel"}>Plan travel</Link></Button>
              <Button asChild size="sm" variant="outline"><Link to="/tour-manager">Tour manager</Link></Button>
            </div>
          </> : <p className="text-sm text-muted-foreground">
            Select a pin or a city below to inspect its music scene{bandId ? ", fame and fans" : ""}.
            {mode === "tour" ? " Use Tour Manager to schedule and confirm legs." : ""}
          </p>}
          <div className="max-h-72 overflow-y-auto space-y-1" aria-label="City list">
            {filtered.map(city => <button key={city.id} type="button" aria-pressed={uiV2Class ? selectedId === city.id : undefined} onClick={() => choose(city.id)}
              className={`block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selectedId === city.id ? "bg-muted" : ""}`}>
              {city.name} <span className="text-muted-foreground">· {city.country}</span>
              {mode === "scene" && sceneStatusByCity[city.id] && <span className="float-right text-violet-500">{sceneStatusByCity[city.id].confirmed_stage}% revealed</span>}
              {bandId && !fameUnavailable && <span className="float-right">{(fame.get(city.id)?.city_fame ?? 0).toLocaleString()}</span>}
            </button>)}
            {filtered.length === 0 && <p className="text-sm text-muted-foreground">No matching cities.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
