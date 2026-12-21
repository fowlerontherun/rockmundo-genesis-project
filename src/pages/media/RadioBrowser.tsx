import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { MediaSocialHeader } from "@/components/media/MediaSocialHeader";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { BarChart3, RadioTower } from "lucide-react";
import { RadioStationArtwork } from '@/components/game-art/RadioStationArtwork';
import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useGameData } from "@/hooks/useGameData";
import { useRadioStations } from "@/hooks/useRadioStations";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { Radio, Users, MapPin, Star, Music, TrendingUp, Search, Filter, Globe, Zap, Send } from "lucide-react";
import { SubmitSongDialog } from "@/components/radio/SubmitSongDialog";
import { CompactSubmissions } from "@/components/radio/CompactSubmissions";

import { MyAirplayStats } from "@/components/radio/MyAirplayStats";
import { SongsInRotation } from "@/components/radio/SongsInRotation";
import { RadioSubmissionWizard } from "@/components/radio/RadioSubmissionWizard";
import { RequestAppearanceButton } from "@/components/media/RequestAppearanceButton";
import type { RadioStation } from "@/hooks/useRadioStations";

const RadioBrowser = () => {
  const navigate = useNavigate();
  const { profileId, userId } = useActiveProfile();
  const { currentCity } = useGameData();
  const { stations, mySubmissions, isLoading, stationsError, submissionsError, retryStations, retrySubmissions } = useRadioStations();
  
  const [activeTab, setActiveTab] = useState<"stations" | "submissions" | "airplay">("stations");
  const [selectedStation, setSelectedStation] = useState<RadioStation | null>(null);
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  const [showBatchSubmitWizard, setShowBatchSubmitWizard] = useState(false);

  // Get user's primary band from membership, not only leadership
  const { data: primaryBandMembership } = usePrimaryBand();
  const primaryBand = primaryBandMembership?.bands
    ? {
        id: primaryBandMembership.bands.id,
        name: primaryBandMembership.bands.name ?? null,
        fame: primaryBandMembership.bands.fame ?? 0,
      }
    : null;

  // Fetch countries the band has visited (performed in)
  const { data: visitedCountries = [] } = useQuery({
    queryKey: ["visited-countries-radio", primaryBand?.id],
    queryFn: async () => {
      if (!primaryBand?.id) return [];
      const { data, error } = await supabase
        .from("band_country_fans")
        .select("country")
        .eq("band_id", primaryBand.id)
        .eq("has_performed", true);
      if (error) throw error;
      return data.map(d => d.country);
    },
    enabled: !!primaryBand?.id,
  });
  
  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [stationType, setStationType] = useState<string>("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [localOnly, setLocalOnly] = useState(false);

  // Auto-set country filter based on user's current city
  useEffect(() => {
    setCountryFilter(currentCity?.country ?? "all");
  }, [profileId, currentCity?.country]);

  // Extract unique values for filters
  const filterOptions = useMemo(() => {
    const genres = new Set<string>();
    const countries = new Set<string>();
    const types = new Set<string>();

    stations.forEach((station) => {
      if (station.station_type) types.add(station.station_type);
      if (station.country) countries.add(station.country);
      station.accepted_genres?.forEach((g) => genres.add(g));
    });

    return {
      genres: Array.from(genres).sort(),
      countries: Array.from(countries).sort(),
      stationTypes: Array.from(types).sort(),
    };
  }, [stations, visitedCountries]);

  // Apply filters
  const filteredStations = useMemo(() => {
    return stations.filter((station) => {
      // Search filter
      if (searchTerm && !station.name.toLowerCase().includes(searchTerm.toLowerCase())) {
        return false;
      }

      // Station type filter
      if (stationType !== "all" && station.station_type !== stationType) {
        return false;
      }

      // Genre filter
      if (genreFilter !== "all" && !station.accepted_genres?.includes(genreFilter)) {
        return false;
      }

      // Country filter
      if (countryFilter !== "all" && station.country !== countryFilter) {
        return false;
      }

      // Local only filter (requires city_id match)
      if (localOnly && currentCity?.id && station.city_id !== currentCity.id) {
        return false;
      }

      return true;
    });
  }, [stations, searchTerm, stationType, genreFilter, countryFilter, localOnly, currentCity]);

  const activeFilterCount = [
    stationType !== "all",
    countryFilter !== "all" && countryFilter !== currentCity?.country,
    genreFilter !== "all",
    localOnly,
  ].filter(Boolean).length;

  if (isLoading) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-48" />)}
        </div>
      </div>
    );
  }

  return (
    <div className={uiV2Class ? `${uiV2Class} container mx-auto min-w-0 space-y-3 p-3 md:p-4` : "container mx-auto py-8 space-y-6"}>
      {uiV2Class && <MediaSocialHeader title="Radio & airplay" scene="radio" description="Discover stations and manage existing song submissions and airplay results." links={[{label:"Media hub",to:"/media"},{label:"PR history",to:"/media/pr-history"},{label:"Inbox",to:"/inbox"}]} />}
      {(stationsError || submissionsError) && <div role="alert" className="rounded border border-destructive p-3 text-sm text-destructive">Radio data could not be loaded. <Button size="sm" variant="outline" onClick={() => { if (stationsError) void retryStations(); if (submissionsError) void retrySubmissions(); }}>Retry</Button></div>}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Radio className="h-8 w-8 text-primary" />
            Radio Stations
          </h1>
          <p className="text-muted-foreground">
            Submit songs and track radio airplay
            {currentCity && (
              <span className="ml-2 text-xs">
                <MapPin className="h-3 w-3 inline" /> Currently in {currentCity.name}, {currentCity.country}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Stats Overview */}
      <div className={uiV2Class ? "grid grid-cols-2 gap-2 md:grid-cols-4" : "grid gap-4 md:grid-cols-4"}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Available Stations</CardTitle>
            <Radio className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{uiV2Class && stationsError ? "—" : filteredStations.length}</div>
            <p className="text-xs text-muted-foreground">{stations.length} total across all countries</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{uiV2Class ? "Combined listed listeners" : "Total Reach"}</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {uiV2Class && (stationsError || filteredStations.some(s => s.listener_base == null)) ? "—" : filteredStations.reduce((sum, s) => sum + (s.listener_base || 0), 0).toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">My Submissions</CardTitle>
            <Music className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{uiV2Class && submissionsError ? "—" : mySubmissions.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{uiV2Class ? "Accepted submissions" : "On Rotation"}</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {uiV2Class && submissionsError ? "—" : mySubmissions.filter((s) => s.status === "accepted").length}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
        <SummaryTabsList label="Radio sections" className="grid-cols-2 lg:grid-cols-3">
          <SummaryTab tab="stations" title="Stations" icon={RadioTower} description="Find a station" />
          <SummaryTab tab="submissions" title="My submissions" icon={Send} description="Songs you sent in" />
          <SummaryTab tab="airplay" title="Airplay stats" icon={BarChart3} description="Where you are played" />
        </SummaryTabsList>

        {/* Stations Tab */}
        <TabsContent value="stations" className="mt-6 space-y-4">
          {/* Batch Submit Card */}
          {primaryBand && (
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <Zap className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-medium">Submit to All Eligible Stations</p>
                    <p className="text-sm text-muted-foreground">
                      Batch submit your songs to matching stations
                    </p>
                  </div>
                </div>
                <Dialog open={showBatchSubmitWizard} onOpenChange={setShowBatchSubmitWizard}>
                  <DialogTrigger asChild>
                    <Button variant="default" className="w-full sm:w-auto">
                      <Send className="mr-2 h-4 w-4" />
                      Batch Submit
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <RadioSubmissionWizard
                      key={`${profileId}:${primaryBand.id}`}
                      bandId={primaryBand.id} 
                      onComplete={() => {
                        setShowBatchSubmitWizard(false);
                      }}
                    />
                  </DialogContent>
                </Dialog>
              </CardContent>
            </Card>
          )}

          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search stations..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            
            <Select value={countryFilter} onValueChange={setCountryFilter}>
              <SelectTrigger className="w-full md:w-48">
                <Globe className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Country" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Countries</SelectItem>
                {filterOptions.countries.map(country => (
                  <SelectItem key={country} value={country}>{country}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={stationType} onValueChange={setStationType}>
              <SelectTrigger className="w-full md:w-40">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {filterOptions.stationTypes.map(type => (
                  <SelectItem key={type} value={type} className="capitalize">{type}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={genreFilter} onValueChange={setGenreFilter}>
              <SelectTrigger className="w-full md:w-40">
                <SelectValue placeholder="Genre" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Genres</SelectItem>
                {filterOptions.genres.map(genre => (
                  <SelectItem key={genre} value={genre}>{genre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Local Only Toggle */}
          {currentCity && (
            <div className="flex items-center space-x-2">
              <Switch
                id="local-only"
                checked={localOnly}
                onCheckedChange={setLocalOnly}
              />
              <Label htmlFor="local-only" className="text-sm">
                Show only stations in {currentCity.name}
              </Label>
            </div>
          )}

          {/* Results count */}
          <p className="text-sm text-muted-foreground">
            Showing {filteredStations.length} of {stations.length} stations
          </p>

          {filteredStations.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center text-muted-foreground">
                No stations match your filters
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredStations.map((station) => (
                <Card key={station.id} className="overflow-hidden hover:shadow-lg transition-shadow">
                  <RadioStationArtwork id={station.id} name={station.name} frequency={station.frequency} />
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <Radio className="h-5 w-5 text-primary" />
                        <div>
                          <CardTitle className="text-lg break-words [overflow-wrap:anywhere]">{station.name}</CardTitle>
                          <CardDescription className="flex items-center gap-1 capitalize">
                            {station.station_type}
                            {station.city_id === currentCity?.id && (
                              <Badge variant="secondary" className="ml-2 text-xs">Local</Badge>
                            )}
                          </CardDescription>
                        </div>
                      </div>
                      <Badge variant="secondary" className="flex items-center gap-1">
                        <Star className="h-3 w-3" />
                        {station.quality_level}/10
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {station.accepted_genres && station.accepted_genres.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {station.accepted_genres.slice(0, 3).map((genre) => (
                          <Badge key={genre} variant="outline" className="text-xs">
                            {genre}
                          </Badge>
                        ))}
                        {station.accepted_genres.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{station.accepted_genres.length - 3}
                          </Badge>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">Listeners</p>
                        <p className="font-medium flex items-center gap-1">
                          <Users className="h-4 w-4" />
                          {(station.listener_base || 0).toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Location</p>
                        <p className="font-medium flex items-center gap-1 capitalize">
                          <MapPin className="h-4 w-4" />
                          {station.country}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => navigate(`/radio/${station.id}`)}
                      >
                        View Details
                      </Button>
                      {station.is_active && station.accepts_submissions && (
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() => {
                            setSelectedStation(station);
                            setShowSubmitDialog(true);
                          }}
                        >
                          Submit Song
                        </Button>
                      )}
                    </div>
                    {station.is_active && (
                      <RequestAppearanceButton
                        mediaType="radio"
                        outletId={station.id}
                        outletName={station.name}
                        minFameRequired={station.min_fame_required ?? 0}
                        label="Request Interview"
                        className="w-full"
                      />
                    )}

                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* My Submissions Tab - Compact with filters */}
        <TabsContent value="submissions" className="mt-6">
          <CompactSubmissions 
            submissions={mySubmissions} 
            isLoading={isLoading} 
          />
        </TabsContent>

        {/* Airplay Stats Tab */}
        <TabsContent value="airplay" className="mt-6 space-y-6">
          {/* My Airplay Stats */}
          {profileId && <MyAirplayStats userId={profileId} />}
          
          {/* Songs in Rotation */}
          {userId && <SongsInRotation userId={userId} />}
          
          {/* Submission Breakdown */}
          <p className="text-sm text-muted-foreground">Only verified playback is included in the live airplay panels above. Accepted submissions do not count as plays.</p>
        </TabsContent>
      </Tabs>

      {selectedStation && (
        <SubmitSongDialog
          open={showSubmitDialog}
          onOpenChange={setShowSubmitDialog}
          station={selectedStation}
        />
      )}
    </div>
  );
};

export default RadioBrowser;
