import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { LiveWorkspaceHeader } from "@/components/gig/LiveWorkspaceHeader";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useState, useEffect, useContext } from "react";
import { MapPin, Plane, Globe, ArrowRight, Calendar } from "lucide-react";
import { WorldDiscoveryNav } from "@/components/world/WorldDiscoveryNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { Link, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { AuthContext } from "@/hooks/use-auth-context";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useTranslation } from "@/hooks/useTranslation";
import { TravelDestinationBrowser } from "@/components/travel/TravelDestinationBrowser";
import { TransportComparison } from "@/components/travel/TransportComparison";
import { DepartureTimePicker } from "@/components/travel/DepartureTimePicker";
import { UpcomingTravelList } from "@/components/travel/UpcomingTravelList";
import { PastTravelList } from "@/components/travel/PastTravelList";
import { TravelTimelineLog } from "@/components/travel/TravelTimelineLog";
import { TravelNotificationPreferences } from "@/components/travel/TravelNotificationPreferences";
import { bookTravel, getTravelTaxForDeparture } from "@/utils/travelSystem";
import {
  CityWithCoords,
  TravelOption,
  fetchCityWithCoords,
  calculateDistance,
  getAvailableModes,
} from "@/utils/dynamicTravel";
import { applyCityDevelopmentToTravelQuotes } from "@/utils/cityDevelopmentTravel";
import { getNextAvailableDeparture, isValidDeparture, formatHourToTime } from "@/utils/transportSchedules";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

interface SelectedDestination {
  city: CityWithCoords;
  distanceKm: number;
  options: TravelOption[];
  cheapestOption: TravelOption | null;
  fastestOption: TravelOption | null;
}

const Travel = () => {
  const { user } = useContext(AuthContext);
  const { profileId } = useActiveProfile();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentCity, setCurrentCity] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const tab = searchParams.has("destination") ? "book" : ["upcoming", "history"].includes(searchParams.get("tab") ?? "") ? searchParams.get("tab")! : "book";
  const [selectedDestination, setSelectedDestination] = useState<SelectedDestination | null>(null);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [travelTaxPreview, setTravelTaxPreview] = useState(0);
  const [travelTaxLoading, setTravelTaxLoading] = useState(false);
  const [travelTaxError, setTravelTaxError] = useState(false);

  const [departureDate, setDepartureDate] = useState<Date | null>(null);
  const [departureHour, setDepartureHour] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    setSelectedDestination(null);
    setSelectedMode(null);
    setDepartureDate(null);
    setDepartureHour(null);
    setProfile(null);
    setCurrentCity(null);
    setLoading(Boolean(profileId));
    const loadTravelData = async () => {
      if (!profileId) {
        setProfile(null);
        setCurrentCity(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setProfile(null);
      setCurrentCity(null);

      try {
        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("*, cities:current_city_id(*)")
          .eq("id", profileId)
          .single();
        if (profileError) throw profileError;
        if (cancelled) return;
        if (profileData) {
          setProfile(profileData);
          if (profileData.cities) setCurrentCity(profileData.cities);
        }
      } catch (error) {
        if (!cancelled) { setLoadError(true); console.error("Error loading travel data:", error); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadTravelData();
    return () => { cancelled = true; };
  }, [profileId, retryKey]);

  const handleSelectDestination = (destination: SelectedDestination) => {
    setSelectedDestination(destination);
    setSelectedMode(null);
    setDepartureDate(null);
    setDepartureHour(null);
    if (destination.cheapestOption) setSelectedMode(destination.cheapestOption.mode);
  };

  useEffect(() => {
    if (selectedMode && !departureDate) {
      const next = getNextAvailableDeparture(selectedMode);
      setDepartureDate(next.date);
      setDepartureHour(next.hour);
    }
  }, [selectedMode, departureDate]);

  useEffect(() => {
    if (!currentCity?.id || !selectedMode || !departureDate || departureHour === null) {
      setTravelTaxPreview(0);
      return;
    }

    const departure = new Date(departureDate);
    if (selectedMode.toLowerCase() !== "private_jet") departure.setHours(departureHour, 0, 0, 0);

    let cancelled = false;
    setTravelTaxLoading(true);
    setTravelTaxError(false);
    void getTravelTaxForDeparture(currentCity.id, departure.toISOString())
      .then((tax) => {
        if (!cancelled) setTravelTaxPreview(tax);
      })
      .catch(() => {
        if (!cancelled) { setTravelTaxPreview(0); setTravelTaxError(true); }
      })
      .finally(() => {
        if (!cancelled) setTravelTaxLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentCity?.id, departureDate, departureHour, selectedMode]);

  useEffect(() => {
    const destId = searchParams.get("destination");
    if (!destId || !currentCity || selectedDestination) return;
    if (destId === currentCity.id) {
      toast.info("You're already in this city.");
      const next = new URLSearchParams(searchParams);
      next.delete("destination");
      next.delete("tab");
      setSearchParams(next, { replace: true });
      return;
    }

    let cancelled = false;
    void (async () => {
      const dest = await fetchCityWithCoords(destId);
      if (cancelled) return;
      if (!dest || dest.latitude == null || dest.longitude == null || currentCity.latitude == null || currentCity.longitude == null) {
        toast.error("Destination not found");
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("destination");
        nextParams.delete("tab");
        setSearchParams(nextParams, { replace: true });
        return;
      }

      const distanceKm = calculateDistance(
        currentCity.latitude,
        currentCity.longitude,
        dest.latitude,
        dest.longitude,
      );
      const baseOptions = getAvailableModes(distanceKm, currentCity, dest);
      const [adjusted] = await applyCityDevelopmentToTravelQuotes(currentCity.id, [{
        city: dest,
        distanceKm,
        options: baseOptions,
        cheapestOption: null,
        fastestOption: null,
      }]);
      if (cancelled) return;
      const options = adjusted?.options ?? baseOptions;
      const available = options.filter((option) => option.available);
      const cheapest = available.length ? available.reduce((best, option) => option.cost < best.cost ? option : best) : null;
      const fastest = available.length ? available.reduce((best, option) => option.durationHours < best.durationHours ? option : best) : null;
      handleSelectDestination({ city: dest, distanceKm, options, cheapestOption: cheapest, fastestOption: fastest });
      const next = new URLSearchParams(searchParams);
      next.delete("destination");
      next.delete("tab");
      setSearchParams(next, { replace: true });
    })().catch(() => { if (!cancelled) { toast.error("Could not load travel options. Choose a destination again."); const next = new URLSearchParams(searchParams); next.delete("destination"); next.delete("tab"); setSearchParams(next, { replace: true }); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, currentCity]);

  const handleBookTravel = async () => {
    if (!user || !selectedDestination || !selectedMode || !currentCity || !departureDate || departureHour === null || !profileId) return;

    const selectedOption = selectedDestination.options.find((option) => option.mode === selectedMode);
    if (!selectedOption?.available || travelTaxLoading || travelTaxError || profile?.cash == null || selectedOption.cost + travelTaxPreview > profile.cash) return;
    if (!isValidDeparture(departureDate, departureHour, selectedMode)) {
      toast.error("Please select a valid departure time");
      return;
    }

    const scheduledDeparture = new Date(departureDate);
    if (selectedMode.toLowerCase() !== "private_jet") scheduledDeparture.setHours(departureHour, 0, 0, 0);

    setIsBooking(true);
    try {
      const result = await bookTravel({
        profileId,
        fromCityId: currentCity.id,
        toCityId: selectedDestination.city.id,
        routeId: `dynamic-${currentCity.id}-${selectedDestination.city.id}`,
        transportType: selectedMode,
        cost: selectedOption.cost,
        durationHours: selectedOption.durationHours,
        comfortRating: selectedOption.comfort,
        scheduledDepartureTime: scheduledDeparture.toISOString(),
      });

      const arrival = new Date(result.arrivalTime);
      toast.success(`Travel booked to ${result.toCityName}`, {
        description: `${formatHourToTime(departureHour)} departure · arrives ${format(arrival, "MMM d, h:mm a")} · fare $${result.fare.toLocaleString()} + $${result.travelTax.toLocaleString()} ${result.fromCityName} travel tax = $${result.totalCost.toLocaleString()}`,
      });

      // The booking has already succeeded. Close the dialog before optional UI refreshes,
      // so a failed refresh cannot suggest the payment/booking itself failed.
      setSelectedDestination(null);
      setSelectedMode(null);
      setDepartureDate(null);
      setDepartureHour(null);
      try {
      const { data: refreshedProfile } = await supabase
        .from("profiles")
        .select("cash,is_traveling,travel_arrives_at")
        .eq("id", profileId)
        .maybeSingle();
      if (refreshedProfile) setProfile((current: any) => ({ ...current, ...refreshedProfile }));

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["profile"] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming-travel"] }),
        queryClient.invalidateQueries({ queryKey: ["past-travel"] }),
        queryClient.invalidateQueries({ queryKey: ["scheduled-activities"] }),
        queryClient.invalidateQueries({ queryKey: ["week-scheduled-activities"] }),
        queryClient.invalidateQueries({ queryKey: ["mobile-day-schedule"] }),
      ]);

      } catch (refreshError) {
        console.warn('Travel booked but the updated schedule could not be refreshed', refreshError);
        toast.warning('Travel booked, but the updated schedule could not be loaded. Refresh the page to see your booking.');
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to book travel");
    } finally {
      setIsBooking(false);
    }
  };

  const selectedOption = selectedDestination?.options.find((option) => option.mode === selectedMode);
  const hasValidDeparture = selectedMode && departureDate && departureHour !== null &&
    isValidDeparture(departureDate, departureHour, selectedMode);
  const previewTotal = (selectedOption?.cost ?? 0) + travelTaxPreview;
  const quoteReady = Boolean(selectedOption?.available && hasValidDeparture && !travelTaxLoading && !travelTaxError);
  const canAffordTotal = profile?.cash != null && previewTotal <= profile.cash;

  if (loading) {
    return (
      <FMPageScaffold title={t("travel.title")} icon={Globe} backTo="/world-map" backLabel="Back to World">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-48 bg-muted rounded" />
        </div>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={t("travel.title")}
      subtitle={t("travel.destination", "Explore the world and travel to new cities for gigs, recording, and more.")}
      icon={Globe}
      backTo="/world-map"
      backLabel="Back to World"
    >
      <WorldDiscoveryNav current="travel" />
      {uiV2Class && <LiveWorkspaceHeader title="Travel and journeys" description="Compare transport, check upcoming departures and manage travel reminders." scene="airport" metrics={[{label:"Current city",value:!loadError ? currentCity?.name ?? null : null},{label:"Character cash",value:!loadError && profile?.cash != null ? `${profile.cash.toLocaleString()}` : null}]} secondaryHref="/tour-manager" secondaryLabel="Tour manager" />}
      {loadError && <Alert role="alert"><AlertTitle>Location and travel balance unavailable</AlertTitle><AlertDescription>We could not verify your character. <Button variant="outline" size="sm" onClick={() => setRetryKey(key => key + 1)}>Retry</Button></AlertDescription></Alert>}
      <Card className={uiV2Class ? "rm-game-panel min-w-0" : "border-primary/20 bg-gradient-to-r from-primary/5 to-transparent"}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <MapPin className="h-5 w-5 text-primary" />
            {t("travel.currentLocation")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {currentCity ? (
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="text-2xl font-semibold break-words">{currentCity.name}</h2>
                <p className="text-muted-foreground">{currentCity.country}</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  <Badge variant="secondary">🎵 {t("nav.music", "Music Scene")}: {currentCity.music_scene}%</Badge>
                  {currentCity.is_coastal && <Badge variant="outline">🏖️ {t("travel.ship", "Coastal")}</Badge>}
                  {currentCity.has_train_network && <Badge variant="outline">🚄 {t("travel.train", "Rail Hub")}</Badge>}
                </div>
              </div>
              <div className="flex gap-2">
                <Button asChild variant="outline">
                  <Link to={`/cities/${currentCity.id}`}>{t("common.viewDetails", "Explore City")}</Link>
                </Button>
                <Badge variant="secondary" className="text-lg px-4 py-2">
                  {profile?.cash == null ? "Balance unavailable" : `💰 ${profile.cash.toLocaleString()}`}
                </Badge>
              </div>
            </div>
          ) : !loadError ? (
            <Alert>
              <MapPin className="h-4 w-4" />
              <AlertTitle>{t("common.noData", "No Location Set")}</AlertTitle>
              <AlertDescription>
                {t("travel.inTransit", "Your character has no confirmed current city. Travel requires a verified location.")}
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(value) => { const next = new URLSearchParams(searchParams); if (value === "book") next.delete("tab"); else next.set("tab", value); next.delete("destination"); setSearchParams(next, { replace: true }); }} className="w-full">
        <SummaryTabsList label="Travel sections" className="grid-cols-2 lg:grid-cols-3">
          <SummaryTab tab="book" title="Book travel" icon={Plane} description="Plan a journey" />
          <SummaryTab tab="upcoming" title="My travel plans" icon={Calendar} description="Journeys booked" />
          <SummaryTab tab="history" title="Past travel" icon={Globe} description="Where you have been" />
        </SummaryTabsList>

        <TabsContent value="book" className={uiV2Class ? "space-y-3" : "space-y-6"}>
          {currentCity ? (
            <TravelDestinationBrowser
              currentCityId={currentCity.id}
              currentCityName={currentCity.name}
              onSelectDestination={handleSelectDestination}
            />
          ) : (
            <Alert>
              <MapPin className="h-4 w-4" />
              <AlertDescription>Set your current location to browse travel destinations.</AlertDescription>
            </Alert>
          )}
        </TabsContent>

        <TabsContent value="upcoming" className={uiV2Class ? "space-y-3" : "space-y-6"}>
          {user && <UpcomingTravelList userId={user.id} />}
          <TravelNotificationPreferences />
        </TabsContent>

        <TabsContent value="history" className={uiV2Class ? "space-y-3" : "space-y-6"}>
          {profileId && <PastTravelList profileId={profileId} />}
          {profileId && <TravelTimelineLog profileId={profileId} includeAllMembers={false} />}
        </TabsContent>
      </Tabs>

      <Dialog open={!!selectedDestination} onOpenChange={(open) => !open && setSelectedDestination(null)}>
        <DialogContent className={uiV2Class ? `${uiV2Class} w-[96vw] max-w-2xl max-h-[90dvh] overflow-y-auto p-3 sm:p-5` : "max-w-lg max-h-[90vh] overflow-y-auto"}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plane className="h-5 w-5" />
              {t("travel.travelTo", "Travel to")} {selectedDestination?.city.name}
            </DialogTitle>
            <DialogDescription>
              {selectedDestination?.city.country} • {selectedDestination?.distanceKm.toLocaleString()} km
            </DialogDescription>
          </DialogHeader>

          {selectedDestination && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-3 bg-muted/50 rounded-lg">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{currentCity?.name}</span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    <span className="font-semibold">{selectedDestination.city.name}</span>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {selectedDestination.city.music_scene}% {t("travel.musicScene")}
                  </div>
                </div>
              </div>

              <TransportComparison
                options={selectedDestination.options}
                selectedMode={selectedMode}
                onSelectMode={(mode) => {
                  setSelectedMode(mode);
                  setDepartureDate(null);
                  setDepartureHour(null);
                }}
                userCash={profile?.cash || 0}
              />

              {selectedMode && selectedOption && (
                <DepartureTimePicker
                  transportType={selectedMode}
                  durationHours={selectedOption.durationHours}
                  selectedDate={departureDate}
                  selectedHour={departureHour}
                  onDateChange={setDepartureDate}
                  onHourChange={setDepartureHour}
                />
              )}

              {selectedOption && (
                <div className="rounded-lg border bg-muted/30 p-4 text-sm">
                  <div className="flex items-center justify-between"><span>Transport fare</span><span className="font-medium">${selectedOption.cost.toLocaleString()}</span></div>
                  <div className="mt-2 flex items-center justify-between">
                    <span>{currentCity?.name ?? "Departure city"} travel tax</span>
                    <span className="font-medium">{travelTaxError ? "Unavailable — change departure to retry" : travelTaxLoading ? "Checking…" : `${travelTaxPreview.toLocaleString()}`}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t pt-3 text-base font-semibold"><span>Estimated total</span><span>{quoteReady ? `${previewTotal.toLocaleString()}` : "Pending"}</span></div>
                  {quoteReady && !canAffordTotal && <p role="status" className="mt-2 text-sm text-destructive">{profile?.cash == null ? "Balance unavailable" : "Insufficient funds for fare and tax."}</p>}
                  <p className="mt-2 text-xs text-muted-foreground">City transport investment is included in the displayed fare/time. The server recalculates the route, Transport rating and mayor-set tax before charging your character.</p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setSelectedDestination(null)}>{t("common.cancel")}</Button>
            <Button
              onClick={handleBookTravel}
              disabled={!quoteReady || !canAffordTotal || isBooking || loadError}
            >
              {isBooking ? t("travel.booking") : t("travel.bookTravel")}
              {quoteReady && <span className="ml-2">(${previewTotal.toLocaleString()})</span>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FMPageScaffold>
  );
};

export default Travel;
