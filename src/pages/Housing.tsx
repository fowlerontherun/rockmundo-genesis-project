import { uiV2Class } from "@/config/uiV2";
import { LifeNavigation } from "@/components/character/LifeNavigation";
import { HousingArtwork } from '@/components/game-art/HousingArtwork';
import { useState, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useGameData } from "@/hooks/useGameData";
import {
  useHousingTypes,
  useRentalTypes,
  usePlayerProperties,
  usePlayerRental,
  useBuyProperty,
  useStartRental,
  useEndRental,
  useSellProperty,
  useToggleRentOut,
  usePlayerCash,
  useMarketPrices,
  useMarketPriceForCountry,
  calculateWeeklyRent,
  calculateSellPrice,
  calculateRentalIncome,
  calculateDailyUpkeep,
  getMarketPrice,
} from "@/hooks/useHousing";
import { Home, Building2, Key, DollarSign, Bed, MapPin, Loader2, Globe, TrendingDown, TrendingUp, Banknote, BarChart3 } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useUserRole } from "@/hooks/useUserRole";
import { PetCataloguePreview } from "@/features/pets/PetCataloguePreview";
import { PetManagementPreview } from "@/features/pets/PetManagementPreview";
import { assessPetHousingPreview } from "@/features/pets/housingPreview";

function useCountriesWithHousing() {
  return useQuery({
    queryKey: ["housing-countries"],
    queryFn: async () => {
      // Paginate to avoid the 1000-row Supabase limit (1280+ housing types)
      const allCountries: string[] = [];
      let offset = 0;
      const batchSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from("housing_types")
          .select("country")
          .eq("is_active", true)
          .range(offset, offset + batchSize - 1);
        if (error) throw error;
        if (data && data.length > 0) {
          data.forEach(d => { if (d.country) allCountries.push(d.country); });
          offset += batchSize;
          hasMore = data.length === batchSize;
        } else {
          hasMore = false;
        }
      }

      const unique = [...new Set(allCountries)].sort();
      return unique as string[];
    },
  });
}

function useCitiesInCountry(country: string | null) {
  return useQuery({
    queryKey: ["cities-in-country", country],
    queryFn: async () => {
      if (!country) return [];
      const { data, error } = await supabase
        .from("cities")
        .select("id, name, cost_of_living")
        .eq("country", country)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!country,
  });
}

const Housing = () => {
  const { currentCity } = useGameData();
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get("tab");
  const tab = requestedTab === "buy" || requestedTab === "rent" ? requestedTab : "owned";
  const switchTab = (value: string) => { const next = new URLSearchParams(params); next.set("tab", value); setParams(next, { replace: true }); };
  const { profileId, userId } = useActiveProfile();
  const { isAdmin, loading: roleLoading } = useUserRole();

  // Filter state — defaults to player's current location
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);

  const { data: countries = [] } = useCountriesWithHousing();
  const activeCountry = selectedCountry ?? currentCity?.country ?? null;
  const { data: citiesInCountry = [] } = useCitiesInCountry(activeCountry);

  // Determine effective city for cost_of_living
  const effectiveCity = useMemo(() => {
    if (selectedCityId) return citiesInCountry.find(c => c.id === selectedCityId) ?? null;
    if (!selectedCountry && currentCity?.country === activeCountry) return currentCity;
    return citiesInCountry[0] ?? null;
  }, [selectedCityId, selectedCountry, citiesInCountry, currentCity, activeCountry]);

  const costOfLiving = effectiveCity?.cost_of_living ?? 50;

  const { data: housingTypes, isLoading: loadingHousing } = useHousingTypes(tab === "buy" ? activeCountry : null);
  const { data: rentalTypes, isLoading: loadingRentals } = useRentalTypes();
  const { data: playerProperties, isLoading: loadingProperties, isError: propertiesError, refetch: retryProperties } = usePlayerProperties();
  const { data: activeRental, isLoading: loadingRental, isError: rentalError, refetch: retryRental } = usePlayerRental();

  const buyProperty = useBuyProperty();
  const startRental = useStartRental();
  const endRental = useEndRental();
  const sellProperty = useSellProperty();
  const toggleRentOut = useToggleRentOut();
  const { data: playerCash = 0 } = usePlayerCash();
  const marketPrice = useMarketPriceForCountry(activeCountry);
  const { data: allMarketPrices = [] } = useMarketPrices();
  const { toast } = useToast();
  const queryClient = useQueryClient();


  const ownedInCountry = playerProperties?.filter(p => p.country === activeCountry) ?? [];
  const ownedIds = new Set(playerProperties?.map(p => p.housing_type_id) ?? []);

  const formatPrice = (amount: number) => `$${amount.toLocaleString()}`;

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Housing"
      subtitle="Manage your accommodation, owned properties and housing costs."
      backTo="/hub/world-social"
      backLabel="Back to World & Social"
      icon={Home}
    >

      {uiV2Class && <LifeNavigation current="Housing" />}
      {!roleLoading && isAdmin() && <PetCataloguePreview housing={assessPetHousingPreview({
        country: currentCity?.country ?? null,
        properties: playerProperties,
        rental: activeRental,
        pending: !profileId || loadingProperties || loadingRental,
        failed: propertiesError || rentalError,
      })}/>}
      
      {!roleLoading && isAdmin() && <PetManagementPreview userId={userId} profileId={profileId}/>}

      <Tabs value={tab} onValueChange={switchTab} className="space-y-3">
        <SummaryTabsList label="Housing sections" className="lg:grid-cols-3">
          <SummaryTab tab="owned" title="My properties" icon={Home} value={!profileId || propertiesError ? "Unavailable" : loadingProperties ? "Loading…" : playerProperties?.length ?? "Unavailable"} description="Owned homes, upkeep and rental income" />
          <SummaryTab tab="rent" title="Rent" icon={Key} value={!profileId || rentalError ? "Unavailable" : loadingRental ? "Loading…" : activeRental ? formatPrice(activeRental.weekly_cost) + "/week" : "No active rental"} description={activeRental?.rental_types?.name ?? "Manage accommodation and browse rentals"} />
          <SummaryTab tab="buy" title="Buy property" icon={Building2} description="Browse homes by country and city" />
        </SummaryTabsList>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link to="/finance/properties">Mortgage marketplace</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/finance/mortgages">My mortgages</Link></Button>
        </div>
        {(tab === "buy" || tab === "rent") && <>
          {/* Country & City Filters */}
      <Card className="bg-muted/30">
        <CardContent className="py-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                <Globe className="h-3 w-3 inline mr-1" />Country
              </label>
              <Select
                value={activeCountry ?? ""}
                onValueChange={(val) => {
                  setSelectedCountry(val);
                  setSelectedCityId(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select country..." />
                </SelectTrigger>
                <SelectContent>
                  {countries.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                <MapPin className="h-3 w-3 inline mr-1" />City (affects rental pricing)
              </label>
              <Select
                value={selectedCityId ?? effectiveCity?.id ?? ""}
                onValueChange={(val) => setSelectedCityId(val)}
                disabled={!activeCountry || citiesInCountry.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select city..." />
                </SelectTrigger>
                <SelectContent>
                  {citiesInCountry.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} (CoL: {c.cost_of_living})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {currentCity && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedCountry(null);
                  setSelectedCityId(null);
                }}
              >
                <MapPin className="h-4 w-4 mr-1" />
                My Location
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
        </>}


        {/* BUY TAB */}
        <TabsContent value="buy" className="space-y-4">
          {/* Cash balance & Market indicator */}
          <div className="flex flex-wrap gap-3 p-3 bg-muted/30 rounded-lg">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Your Cash:</span>
              <span className="text-sm font-bold text-primary">{formatPrice(playerCash)}</span>
            </div>
            {marketPrice && (
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Market:</span>
                <span className={`text-sm font-bold ${
                  marketPrice.trend === 'rising' ? 'text-green-500' : 
                  marketPrice.trend === 'falling' ? 'text-destructive' : 
                  'text-muted-foreground'
                }`}>
                  {marketPrice.trend === 'rising' ? '📈' : marketPrice.trend === 'falling' ? '📉' : '➡️'}
                  {' '}{(Number(marketPrice.price_multiplier) * 100 - 100).toFixed(1)}%
                  {' '}({marketPrice.trend})
                </span>
              </div>
            )}
          </div>

          {!activeCountry ? (
            <EmptyState icon={MapPin} title="No Country Selected" description="Select a country above to see available properties." />
          ) : loadingHousing ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : (
            <div className={uiV2Class ? "grid gap-2 md:grid-cols-2 2xl:grid-cols-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
              {housingTypes?.map((ht) => {
                const owned = ownedIds.has(ht.id);
                const mult = marketPrice ? Number(marketPrice.price_multiplier) : 1;
                const currentPrice = getMarketPrice(ht.base_price, mult);
                const canAfford = playerCash >= currentPrice;
                const priceChange = mult !== 1 ? ((mult - 1) * 100) : 0;
                return (
                  <Card key={ht.id} className={owned ? "border-primary/50 bg-primary/5" : ""}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className="text-xs">Tier {ht.tier}</Badge>
                        <Badge className="text-xs">{ht.bedrooms} <Bed className="h-3 w-3 ml-0.5" /></Badge>
                      </div>
                      <CardTitle className="text-base mt-1">{ht.name}</CardTitle>
                      <CardDescription className="text-xs">{ht.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="pb-2">
                      <HousingArtwork id={ht.id} name={ht.name} imageUrl={ht.image_url} />
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-primary">{formatPrice(currentPrice)}</span>
                          {priceChange !== 0 && (
                            <span className={`text-xs font-medium ${priceChange > 0 ? 'text-green-500' : 'text-destructive'}`}>
                              {priceChange > 0 ? '▲' : '▼'}{Math.abs(priceChange).toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">{activeCountry}</span>
                      </div>
                      {mult !== 1 && (
                        <p className="text-xs text-muted-foreground">
                          Base: {formatPrice(ht.base_price)}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        Daily upkeep: {formatPrice(calculateDailyUpkeep(currentPrice))}
                      </p>
                    </CardContent>
                    <CardFooter>
                      {owned ? (
                        <Badge variant="secondary" className="w-full justify-center">Owned</Badge>
                      ) : (
                        <Button
                          className="w-full"
                          size="sm"
                          onClick={() => buyProperty.mutate({ housingType: ht, country: activeCountry!, marketMultiplier: mult })}
                          disabled={buyProperty.isPending || !canAfford}
                        >
                          {buyProperty.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <DollarSign className="h-4 w-4 mr-1" />}
                          {canAfford ? `Buy ${formatPrice(currentPrice)}` : "Can't Afford"}
                        </Button>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* RENT TAB */}
        <TabsContent value="rent" className="space-y-4">
          {rentalError && <div role="alert" className="rounded border border-destructive p-3 text-destructive">Could not verify your rental. <Button variant="outline" size="sm" onClick={() => void retryRental()}>Retry</Button></div>}
          {activeRental && (
            <Card className="border-primary/50 bg-primary/5">
              <CardHeader>
                <CardTitle className="text-base">Current Rental</CardTitle>
                <CardDescription>
                  {activeRental.rental_types?.name} in {activeRental.country} — {formatPrice(activeRental.weekly_cost)}/week
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => { if (window.confirm('End your current rental lease? This action cannot be undone.')) endRental.mutate(activeRental.id); }}
                  disabled={endRental.isPending}
                >
                  End Lease
                </Button>
              </CardFooter>
            </Card>
          )}

          {!activeCountry ? (
            <EmptyState icon={MapPin} title="No Country Selected" description="Select a country above to see rental options." />
          ) : loadingRentals ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : (
            <>
              {effectiveCity && (
                <p className="text-xs text-muted-foreground">
                  Prices based on {effectiveCity.name} cost of living ({costOfLiving})
                </p>
              )}
              <div className={uiV2Class ? "grid gap-2 md:grid-cols-2 2xl:grid-cols-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
                {rentalTypes?.map((rt) => {
                  const weeklyCost = calculateWeeklyRent(rt.base_weekly_cost, costOfLiving);
                  const isCurrentRental = activeRental?.rental_type_id === rt.id && activeRental?.country === activeCountry;
                  return (
                    <Card key={rt.id} className={isCurrentRental ? "border-primary/50 bg-primary/5" : ""}>
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <Badge variant="outline" className="text-xs">Tier {rt.tier}</Badge>
                        </div>
                        <CardTitle className="text-base">{rt.name}</CardTitle>
                        <CardDescription className="text-xs">{rt.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="mb-3"><HousingArtwork id={rt.id} name={rt.name} /></div>
                        <div className="flex items-center justify-between">
                          <span className="text-lg font-bold text-primary">{formatPrice(weeklyCost)}/week</span>
                          <span className="text-xs text-muted-foreground">Base: {formatPrice(rt.base_weekly_cost)}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Daily: {formatPrice(Math.round(weeklyCost / 7))}
                        </p>
                      </CardContent>
                      <CardFooter>
                        {isCurrentRental ? (
                          <Badge variant="secondary" className="w-full justify-center">Current Rental</Badge>
                        ) : (
                          <Button
                            className="w-full"
                            size="sm"
                            onClick={() => { if (effectiveCity?.id) startRental.mutate({ rentalType: rt, country: activeCountry!, weeklyCost, cityId: effectiveCity.id }); }}
                            disabled={startRental.isPending || !!activeRental || rentalError || !effectiveCity?.id}
                          >
                            {startRental.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Key className="h-4 w-4 mr-1" />}
                            Start Renting
                          </Button>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </TabsContent>

        {/* OWNED TAB */}
        <TabsContent value="owned" className="space-y-4">
          {propertiesError && <div role="alert" className="rounded border border-destructive p-3 text-destructive">Could not load your properties. <Button variant="outline" size="sm" onClick={() => void retryProperties()}>Retry</Button></div>}
          {loadingProperties ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : propertiesError ? null : !playerProperties?.length ? (
            <div className="space-y-3"><EmptyState icon={Home} title="No Properties" description="You don't own any properties yet." /><div className="flex flex-wrap justify-center gap-2"><Button onClick={() => switchTab("buy")}>Browse homes</Button><Button variant="outline" onClick={() => switchTab("rent")}>Find accommodation</Button></div></div>
          ) : (
            <>
              {/* Summary */}
              {(() => {
                const totalUpkeep = playerProperties.reduce((s, p) => s + (p.daily_upkeep || calculateDailyUpkeep(p.purchase_price)), 0);
                const totalRentalIncome = playerProperties.reduce((s, p) => s + (p.is_rented_out ? (p.rental_income_daily || calculateRentalIncome(p.purchase_price)) : 0), 0);
                const net = totalRentalIncome - totalUpkeep;
                return (
                  <div className="flex flex-wrap gap-4 p-3 bg-muted/30 rounded-lg text-sm">
                    <div className="flex items-center gap-1">
                      <TrendingDown className="h-4 w-4 text-destructive" />
                      <span className="text-muted-foreground">Daily Upkeep:</span>
                      <span className="font-bold text-destructive">{formatPrice(totalUpkeep)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <TrendingUp className="h-4 w-4 text-green-500" />
                      <span className="text-muted-foreground">Daily Rental Income:</span>
                      <span className="font-bold text-green-500">{formatPrice(totalRentalIncome)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <DollarSign className="h-4 w-4" />
                      <span className="text-muted-foreground">Net Daily:</span>
                      <span className={`font-bold ${net >= 0 ? "text-green-500" : "text-destructive"}`}>{net >= 0 ? "+" : ""}{formatPrice(net)}</span>
                    </div>
                  </div>
                );
              })()}

              <div className={uiV2Class ? "grid gap-2 md:grid-cols-2 2xl:grid-cols-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
                {playerProperties.map((pp) => {
                  const countryMarket = allMarketPrices.find(m => m.country === pp.country);
                  const mult = countryMarket ? Number(countryMarket.price_multiplier) : 1;
                  const upkeep = pp.daily_upkeep || calculateDailyUpkeep(pp.purchase_price);
                  const rentalIncome = pp.is_rented_out ? (pp.rental_income_daily || calculateRentalIncome(pp.purchase_price)) : 0;
                  const sellPrice = calculateSellPrice(pp.purchase_price, mult);
                  const marketValue = getMarketPrice(pp.housing_types?.base_price ?? pp.purchase_price, mult);
                  const netDaily = rentalIncome - upkeep;

                  return (
                    <Card key={pp.id} className={uiV2Class && "rm-game-panel border-t-2 border-t-primary"}>
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <Badge variant="outline" className="text-xs">{pp.country}</Badge>
                          <div className="flex gap-1">
                            {pp.is_primary && <Badge className="text-xs">Primary</Badge>}
                            {pp.is_rented_out && <Badge variant="secondary" className="text-xs">Rented Out</Badge>}
                          </div>
                        </div>
                        <CardTitle className="text-base">{pp.housing_types?.name ?? "Property"}</CardTitle>
                        <CardDescription className="text-xs">
                          Purchased for {formatPrice(pp.purchase_price)}
                          {mult !== 1 && (
                            <span className={`ml-2 ${mult > 1 ? 'text-green-500' : 'text-destructive'}`}>
                              Market value: {formatPrice(marketValue)} ({mult > 1 ? '▲' : '▼'}{((mult - 1) * 100).toFixed(1)}%)
                            </span>
                          )}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="pb-2">
                        <HousingArtwork id={pp.housing_type_id} name={pp.housing_types?.name ?? "Property"} imageUrl={pp.housing_types?.image_url} />
                      </CardContent>
                      <CardContent className="pb-2 space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground flex items-center gap-1"><TrendingDown className="h-3 w-3" /> Upkeep/day</span>
                          <span className="text-destructive font-medium">-{formatPrice(upkeep)}</span>
                        </div>
                        {pp.is_rented_out && (
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground flex items-center gap-1"><TrendingUp className="h-3 w-3" /> Rental income/day</span>
                            <span className="text-green-500 font-medium">+{formatPrice(rentalIncome)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-xs border-t border-border pt-1">
                          <span className="text-muted-foreground">Net daily</span>
                          <span className={`font-bold ${netDaily >= 0 ? "text-green-500" : "text-destructive"}`}>
                            {netDaily >= 0 ? "+" : ""}{formatPrice(netDaily)}
                          </span>
                        </div>
                      </CardContent>
                      <CardFooter className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => toggleRentOut.mutate(pp)}
                          disabled={toggleRentOut.isPending}
                        >
                          {pp.is_rented_out ? "Stop Renting" : "Rent Out"}
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          className="flex-1"
                          onClick={() => { if (window.confirm(`Sell this property for ${formatPrice(sellPrice)}? You will lose ownership.`)) sellProperty.mutate({ property: pp, marketMultiplier: mult }); }}
                          disabled={sellProperty.isPending}
                        >
                          Sell {formatPrice(sellPrice)}
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default Housing;
