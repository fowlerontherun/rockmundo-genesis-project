import { useSectionTab } from "@/hooks/useSectionTab";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAvailableCountries, useAvailableGenres } from "@/hooks/useCountryCharts";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { TrendingUp, TrendingDown, Minus, Trophy, Music, BarChart3 } from "lucide-react";
import { TrackableSongPlayer } from "@/components/audio/TrackableSongPlayer";
import { SongVoting } from "@/components/audio/SongVoting";
import { useVoteWeightedScore } from "@/hooks/useVoteWeightedScore";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const CompetitiveCharts = () => {
  const [menuTab, setMenuTab] = useSectionTab("streams", ["streams", "digital", "cd", "vinyl", "records"]);

  const [country, setCountry] = useState("all");
  const [genre, setGenre] = useState("all");

  const { data: genres = [], isError: genresError, refetch: retryGenres } = useAvailableGenres();
  const { data: countries = [], isError: countriesError, refetch: retryCountries } = useAvailableCountries();
  const { data: chartEntries, isLoading, isError, refetch } = useQuery({
    queryKey: ["competitive-chart-editions", country, genre],
    queryFn: async () => {
      const types = ["streaming", "record_sales", "digital_sales", "cd_sales", "vinyl_sales"];
      const editions = await Promise.all(types.map(async type => {
        let latestQuery = (supabase as any).from("chart_entries").select("chart_date").eq("chart_type", type).eq("country", country);
        if (genre !== "all") latestQuery = latestQuery.eq("genre", genre);
        const { data: latest, error: dateError } = await latestQuery.order("chart_date", { ascending: false }).limit(1).maybeSingle();
        if (dateError) throw dateError;
        if (!latest?.chart_date) return [];
        let query = (supabase as any).from("chart_entries")
          .select("*, songs(id,title,genre,user_id,band_id,audio_url,audio_generation_status,bands(name),profiles:profile_id(display_name,username))")
          .eq("chart_type", type).eq("country", country).eq("chart_date", latest.chart_date);
        if (genre !== "all") query = query.eq("genre", genre);
        const { data, error } = await query.order("rank", { ascending: true }).order("id", { ascending: true }).limit(100);
        if (error) throw error;
        return data ?? [];
      }));
      return editions.flat() as any[];
    },
  });

  // Get vote-weighted scores for chart songs
  const songIds = chartEntries?.map(e => e.song_id).filter(Boolean) || [];
  const { data: voteScores } = useVoteWeightedScore(songIds);

  const getTrendIcon = (trend: string) => {
    if (trend === "up") return <TrendingUp className="h-4 w-4 text-green-500" />;
    if (trend === "down") return <TrendingDown className="h-4 w-4 text-red-500" />;
    return <Minus className="h-4 w-4 text-muted-foreground" />;
  };

  const renderChartTable = (data: any[], type: string) => {
    if (isLoading) {
      return (
        <div className="text-center py-12 text-muted-foreground">
          <p>Loading chart data...</p>
        </div>
      );
    }

    if (isError) return <div role="alert" className="py-8 text-center">Chart data unavailable. <Button variant="outline" onClick={() => void refetch()}>Retry</Button></div>;
    if (!data || data.length === 0) {
      return (
        <div className="text-center py-12 text-muted-foreground">
          <Music className="h-16 w-16 mx-auto mb-4 opacity-50" />
          <p>No chart data available yet</p>
          <p className="text-sm mt-2">No edition found for the selected market and chart type.</p>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Edition: {data[0].chart_date} · {country === "all" ? "Worldwide" : country} · Genre filter retains published ranks</p>
        {data.map((entry) => {
          const song = entry.songs;
          const artistName =
            song?.bands?.name ||
            song?.profiles?.display_name ||
            song?.profiles?.username ||
            "Unknown Artist";
          const voteScore = voteScores?.[entry.song_id];
          
          return (
            <Card key={entry.id || entry.song_id} className="hover:bg-secondary/50 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10">
                    <span className="text-2xl font-bold text-primary">
                      {entry.rank ?? "—"}
                    </span>
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold truncate">{song?.title || "Unknown Song"}</h3>
                      {entry.rank === 1 && <Trophy className="h-4 w-4 text-yellow-500 shrink-0" />}
                    </div>
                    <p className="text-sm text-muted-foreground truncate">{artistName}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <Badge variant="outline" className="text-xs">
                        {song?.genre || "Unknown"}
                      </Badge>
                      {entry.weeks_on_chart && (
                        <span className="text-xs text-muted-foreground">
                          {entry.weeks_on_chart} week{entry.weeks_on_chart !== 1 ? "s" : ""} on chart
                        </span>
                      )}
                      {voteScore && voteScore.weightedScore !== 0 && (
                        <Badge variant={voteScore.weightedScore > 0 ? "default" : "destructive"} className="text-xs">
                          {voteScore.weightedScore > 0 ? "+" : ""}{voteScore.weightedScore} votes
                        </Badge>
                      )}
                    </div>
                    
                    {/* Audio Player with tracking */}
                    {song?.audio_url && (
                      <div className="mt-2">
                        <TrackableSongPlayer
                          songId={song.id}
                          audioUrl={song.audio_url}
                          generationStatus={song.audio_generation_status}
                          title={song.title}
                          artist={artistName}
                          compact
                          source="competitive_charts"
                        />
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0 space-y-2">
                    {type === "streams" ? (
                      <div className="text-lg font-bold text-primary">
                        {entry.weekly_plays?.toLocaleString() ?? "—"} period streams
                      </div>
                    ) : (
                      <div className="text-lg font-bold text-primary">
                        {entry.weekly_plays?.toLocaleString() ?? "—"} period sales
                      </div>
                    )}
                    {entry.trend && (
                      <div className="flex items-center justify-end gap-1 text-sm text-muted-foreground">
                        {getTrendIcon(entry.trend)}
                        {entry.trend_change && Math.abs(entry.trend_change)}
                      </div>
                    )}
                    
                    {/* Voting */}
                    {song?.id && (
                      <SongVoting songId={song.id} compact showCounts />
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  const streamChartData = chartEntries?.filter(e => e.chart_type === "streaming") || [];
  const recordSalesData = chartEntries?.filter(e => e.chart_type === "record_sales") || [];
  const digitalSalesData = chartEntries?.filter(e => e.chart_type === "digital_sales") || [];
  const cdSalesData = chartEntries?.filter(e => e.chart_type === "cd_sales") || [];
  const vinylSalesData = chartEntries?.filter(e => e.chart_type === "vinyl_sales") || [];

  return (
    <FMPageScaffold
      title="Competitive Charts"
      subtitle="Latest published edition for each format and selected market"
      icon={BarChart3}
      backTo="/music/charts"
    >


      {(genresError || countriesError) && <p role="alert">Some filter options are unavailable. <Button variant="outline" onClick={() => { void retryGenres(); void retryCountries(); }}>Retry filters</Button></p>}
      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Country</label>
              <Select value={country} onValueChange={setCountry}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Worldwide</SelectItem>
                  {countries.filter(c => c !== "Global" && c !== "all").map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">Genre</label>
              <Select value={genre} onValueChange={setGenre}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Genres</SelectItem>
                  {genres.filter(g => g.toLowerCase() !== "all").map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Chart Tabs */}
      <Tabs value={menuTab} onValueChange={setMenuTab} className="space-y-4">
        <SummaryTabsList label="CompetitiveCharts sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <SummaryTab tab="streams" title="Streams" icon={BarChart3} />
          <SummaryTab tab="digital" title="Digital Sales" icon={BarChart3} />
          <SummaryTab tab="cd" title="CD Sales" icon={BarChart3} />
          <SummaryTab tab="vinyl" title="Vinyl Sales" icon={BarChart3} />
          <SummaryTab tab="records" title="Record Sales" icon={BarChart3} />
        </SummaryTabsList>

        <TabsContent value="streams" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Top Streaming Songs</CardTitle>
              <CardDescription>Most streamed songs across all platforms</CardDescription>
            </CardHeader>
            <CardContent>
              {renderChartTable(streamChartData, "streams")}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="digital" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Digital Sales Chart</CardTitle>
              <CardDescription>Top selling digital downloads</CardDescription>
            </CardHeader>
            <CardContent>
              {renderChartTable(digitalSalesData, "sales")}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cd" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>CD Sales Chart</CardTitle>
              <CardDescription>Top selling CDs</CardDescription>
            </CardHeader>
            <CardContent>
              {renderChartTable(cdSalesData, "sales")}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vinyl" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Vinyl Sales Chart</CardTitle>
              <CardDescription>Top selling vinyl records</CardDescription>
            </CardHeader>
            <CardContent>
              {renderChartTable(vinylSalesData, "sales")}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="records" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Overall Record Sales</CardTitle>
              <CardDescription>Combined physical record sales</CardDescription>
            </CardHeader>
            <CardContent>
              {renderChartTable(recordSalesData, "sales")}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default CompetitiveCharts;