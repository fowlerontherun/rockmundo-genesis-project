import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { MediaSocialHeader } from "@/components/media/MediaSocialHeader";
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Disc3, Search, MapPin, ArrowRight, Crown, Loader2, Building2, ShoppingCart } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { supabase } from "@/integrations/supabase/client";
import { normalizeNightClubRecord, type CityNightClub } from "@/utils/worldEnvironment";
import { useAllClubReputations, getTierLabel, getTierColor, type ClubReputation } from "@/hooks/useClubReputation";
import { useOwnedNightclubs, usePurchaseNightclub, getPurchasePrice } from "@/hooks/useNightclubOwnership";
import { useOptionalGameData } from "@/hooks/useGameData";
import { UndergroundScenePanel } from "@/features/underground/UndergroundScenePanel";
import { SubstancePanel } from "@/features/underground/SubstancePanel";
import { SceneContactsPanel } from "@/features/underground/SceneContactsPanel";
import { ScandalHeatPanel } from "@/features/underground/ScandalHeatPanel";
import { RecoveryPanel } from "@/features/underground/RecoveryPanel";
import { SceneStoriesPanel } from "@/features/underground/SceneStoriesPanel";
import { DjCareerOverview } from "@/features/nightclub-dj/DjCareerOverview";

const QUALITY_LABELS: Record<number, string> = {
  1: "Underground",
  2: "Neighborhood",
  3: "Boutique",
  4: "Premier",
  5: "Legendary",
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

interface ClubWithCity extends CityNightClub {
  cityName: string;
  country: string;
}

const NightclubHub = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [qualityFilter, setQualityFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  const { data: reputations = [] } = useAllClubReputations();
  const { data: ownedClubs = [] } = useOwnedNightclubs();
  const purchaseClub = usePurchaseNightclub();
  const gameData = useOptionalGameData();
  const activeProfile = gameData?.profile;
  const playerCityId = activeProfile?.current_city_id ?? null;

  const ownedClubIds = useMemo(() => new Set(ownedClubs.map((c) => c.club_id)), [ownedClubs]);
  const repMap = useMemo(() => {
    const m = new Map<string, ClubReputation>();
    reputations.forEach((r) => m.set(r.club_id, r));
    return m;
  }, [reputations]);

  const { data: clubs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["all-nightclubs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("city_night_clubs")
        .select("*, cities:city_id(name, country)")
        .order("quality_level", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((row: any) => {
        const normalized = normalizeNightClubRecord(row as Record<string, unknown>);
        return {
          ...normalized,
          cityName: row.cities?.name ?? "Unknown",
          country: row.cities?.country ?? "",
        } as ClubWithCity;
      });
    },
  });

  const cities = useMemo(() => {
    const set = new Set<string>();
    clubs.forEach((c) => set.add(c.cityName));
    return Array.from(set).sort();
  }, [clubs]);

  const filtered = useMemo(() => {
    return clubs.filter((club) => {
      if (search && !club.name.toLowerCase().includes(search.toLowerCase()) && !club.cityName.toLowerCase().includes(search.toLowerCase())) return false;
      if (qualityFilter !== "all" && club.qualityLevel !== Number(qualityFilter)) return false;
      if (cityFilter !== "all" && club.cityName !== cityFilter) return false;
      return true;
    });
  }, [clubs, search, qualityFilter, cityFilter]);

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Nightclubs"
      subtitle={`${isLoading || isError ? "Venue directory" : `${clubs.length} venues worldwide`} · nightlife, underground scene and recovery`}
      icon={Disc3}
      backTo="/hub/world-social"
      backLabel="Back to World"
    >
      {uiV2Class && <MediaSocialHeader title="Nightlife & music scene" scene="nightclub" description="Discover local clubs, DJ opportunities and existing scene activities." links={[{label:"Community",to:"/social"},{label:"World",to:"/world-map"}]} />}
      {ownedClubs.length > 0 && (
        <Card className="border-primary/30 bg-primary/5 cursor-pointer" onClick={() => navigate("/nightclub-management")}>
          <CardContent className="py-3 px-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">My Nightclubs ({ownedClubs.length})</span>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      )}

      {activeProfile?.id && <DjCareerOverview profileId={activeProfile.id} clubs={clubs} />}

      <details className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-semibold">Nightlife, contacts and recovery</summary><div className="mt-4 space-y-4">
      <SceneStoriesPanel profileId={activeProfile?.id ?? null} surface="nightclub" />
      <UndergroundScenePanel profileId={activeProfile?.id ?? null} age={Number(activeProfile?.age ?? 0)} />
      {activeProfile?.id && <SubstancePanel profileId={activeProfile.id} age={Number(activeProfile?.age ?? 0)} />}
      {activeProfile?.id && <RecoveryPanel />}
      {activeProfile?.id && <SceneContactsPanel profileId={activeProfile.id} age={Number(activeProfile?.age ?? 0)} />}
      {activeProfile?.id && <ScandalHeatPanel profileId={activeProfile.id} />}

      </div></details>
      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search clubs or cities..." value={search} onChange={(e) => setSearch(e.target.value)} className="min-h-11 pl-9" aria-label="Search nightclubs" />
          </div>
          <div className="flex gap-2">
            <Select value={qualityFilter} onValueChange={setQualityFilter}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Quality" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All Tiers</SelectItem>{[1, 2, 3, 4, 5].map((q) => <SelectItem key={q} value={String(q)}>{QUALITY_LABELS[q]}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={cityFilter} onValueChange={setCityFilter}>
              <SelectTrigger className="w-full"><SelectValue placeholder="City" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All Cities</SelectItem>{cities.map((city) => <SelectItem key={city} value={city}>{city}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : isError ? (<div role="alert">Nightclub directory unavailable. <Button variant="outline" onClick={() => void refetch()}>Retry</Button></div>) : filtered.length === 0 ? (
        <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No nightclubs match your filters.</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((club) => {
            const rep = repMap.get(club.id);
            const qualityLabel = QUALITY_LABELS[club.qualityLevel] ?? `Tier ${club.qualityLevel}`;
            const owned = ownedClubIds.has(club.id);
            const canBuy = !owned && club.cityId === playerCityId;
            const price = getPurchasePrice(club.qualityLevel);
            return (
              <Card key={club.id} className="cursor-pointer transition-colors hover:border-primary/50" onClick={() => navigate(`/nightclub/${club.id}`)}>
                <CardContent className="py-3 px-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold break-words">{club.name}</span>
                        <Badge variant="secondary" className="text-[10px]">{qualityLabel}</Badge>
                        {owned && <Badge className="text-[10px] bg-primary/20 text-primary border-primary/30"><Building2 className="h-2.5 w-2.5 mr-0.5" /> Owned</Badge>}
                        {rep && <Badge variant="outline" className={`text-[10px] ${getTierColor(rep.reputation_tier)}`}><Crown className="h-2.5 w-2.5 mr-0.5" />{getTierLabel(rep.reputation_tier)}</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <MapPin className="h-3 w-3" />
                        <span>{club.cityName}</span>
                        {club.coverCharge ? <span>• Cover {currencyFormatter.format(club.coverCharge)}</span> : null}
                        {club.capacity ? <span>• Cap {club.capacity}</span> : null}
                        {rep && <span>• {rep.visit_count} visits</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canBuy && (
                        <Button size="sm" variant="outline" className="text-xs" disabled={purchaseClub.isPending} onClick={(e) => { e.stopPropagation(); purchaseClub.mutate({ clubId: club.id }); }}>
                          <ShoppingCart className="h-3 w-3 mr-1" /> Buy {currencyFormatter.format(price)}
                        </Button>
                      )}
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </FMPageScaffold>
  );
};

export default NightclubHub;
