import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";
import { ArtworkFrame } from "@/components/game-art/GameArtwork";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useGameData } from "@/hooks/useGameData";
import { useActiveProfile } from "@/hooks/useActiveProfile";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SongFilters } from "@/components/songs/SongFilters";
import { SongDetailDialog } from "@/components/songs/SongDetailDialog";
import { Music, ArrowLeft, Star, Calendar, Music2, Archive, Headphones, Flame, TrendingUp, RefreshCw, Handshake, LayoutGrid
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { SongArchiveButton } from "@/components/song/SongArchiveButton";
import { ContributeSongToBandButton } from "@/components/song/ContributeSongToBandButton";

import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SongPlayer } from "@/components/audio/SongPlayer";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { useRecalculateSongMetrics } from "@/hooks/useSongCovers";
import { SongCoverLicensingDialog } from "@/components/songs/SongCoverLicensingDialog";


const SongManager = () => {
  const navigate = useNavigate();
  const { profile } = useGameData();
  const { profileId } = useActiveProfile();
  const user = { id: profile?.user_id };
  const [searchQuery, setSearchQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("all");
  const [sortBy, setSortBy] = useState("date_desc");
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [songTab, setSongTab] = useSectionTab("active", ["active", "archived"]);
  const showArchived = songTab === "archived";
  const [licensingSong, setLicensingSong] = useState<any | null>(null);
  const recalcMetrics = useRecalculateSongMetrics();


  const { data: songs, isLoading, isError, refetch } = useQuery({
    queryKey: ["user-songs", profileId, user?.id],
    queryFn: async () => {
      if (!profileId) return [];

      let query = supabase
        .from("songs")
        .select(`
          *,
          bands (
            name,
            genre
          )
        `);

      // Account-owned legacy rows may belong to a different character slot.
      // Never fall back to account ownership in a character-specific catalog.
      query = query.eq("profile_id", profileId);

      const allSongs: any[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 499);
        if (error) throw error;
        allSongs.push(...(data ?? []));
        if (!data || data.length < 500) break;
      }
      return allSongs;
    },
    enabled: !!profileId,
  });

  // Fetch rehearsal levels for songs (scoped to the active character's bands)
  const { data: rehearsalData, isLoading: rehearsalLoading, isError: rehearsalError, refetch: retryFamiliarity } = useQuery({
    queryKey: ["song-rehearsals", profileId],
    queryFn: async () => {
      if (!profileId) return [];

      const { data: bandMembers, error: membershipError } = await supabase
        .from("band_members")
        .select("band_id")
        .eq("profile_id", profileId)
        .eq("member_status", "active");

      if (membershipError) throw membershipError;
      if (!bandMembers || bandMembers.length === 0) return [];

      const bandIds = bandMembers.map(bm => bm.band_id);

      const { data, error } = await supabase
        .from("band_song_familiarity")
        .select("song_id, band_id, familiarity_percentage, familiarity_minutes, last_rehearsed_at")
        .in("band_id", bandIds);

      if (error) throw error;
      return data || [];
    },
    enabled: !!profileId,
  });


  const availableGenres = useMemo(() => {
    if (!songs) return [];
    const genres = new Set(songs.map((song) => song.genre));
    return Array.from(genres).sort();
  }, [songs]);

  const filteredSongs = useMemo(() => {
    if (!songs) return [];

    let filtered = [...songs];

    // Filter by archived status
    filtered = filtered.filter((song) => 
      showArchived ? song.archived === true : song.archived !== true
    );

    if (searchQuery) {
      filtered = filtered.filter((song) =>
        song.title.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    if (genreFilter !== "all") {
      filtered = filtered.filter((song) => song.genre === genreFilter);
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "date_desc":
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        case "date_asc":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case "quality_desc":
          return (b.quality_score || 0) - (a.quality_score || 0);
        case "quality_asc":
          return (a.quality_score || 0) - (b.quality_score || 0);
        case "title_asc":
          return a.title.localeCompare(b.title);
        case "title_desc":
          return b.title.localeCompare(a.title);
        default:
          return 0;
      }
    });

    return filtered;
  }, [songs, searchQuery, genreFilter, sortBy, showArchived]);

  const stats = useMemo(() => {
    if (!songs) return { total: 0, avgQuality: 0, genres: 0 };

    const total = songs.length;
    const avgQuality = total > 0
      ? Math.round(songs.reduce((sum, s) => sum + (s.quality_score || 0), 0) / total)
      : 0;
    const genres = new Set(songs.map((s) => s.genre)).size;

    return { total, avgQuality, genres };
  }, [songs]);

  const getRehearsalLevel = (songId: string, bandId?: string | null) => {
    if (!rehearsalData || rehearsalError || rehearsalLoading) return null;
    // For multiple bands show the highest recorded familiarity, not a random band row.
    return rehearsalData.filter(r => r.song_id === songId && (!bandId || r.band_id === bandId))
      .sort((a, b) => (b.familiarity_percentage ?? 0) - (a.familiarity_percentage ?? 0))[0] ?? null;
  };

  const renderSongActions = (song: (typeof filteredSongs)[number]) => (
    <>
                  {/* Audio Player Preview */}
                  {(song.audio_url || song.audio_generation_status) && (
                    <div className="pt-2 border-t" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2 mb-2">
                        <Headphones className="h-3 w-3 text-primary" />
                        <span className="text-xs text-muted-foreground">Audio Available</span>
                      </div>
                      <SongPlayer
                        audioUrl={song.audio_url}
                        generationStatus={song.audio_generation_status}
                        compact
                      />
                    </div>
                  )}

                  {song.catalog_status && (
                    <Badge variant="outline" className="text-xs">
                      {song.catalog_status}
                    </Badge>
                  )}

                  {/* Band contribution + Archive/Delete */}
                  <div className="pt-2 border-t flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <ContributeSongToBandButton
                      songId={song.id}
                      songTitle={song.title}
                      songBandId={song.band_id}
                    />
                    <SongArchiveButton 
                      songId={song.id}
                      songTitle={song.title}
                      isArchived={song.archived || false}
                      variant="ghost"
                      size="sm"
                      showDelete={!song.archived}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs gap-1"
                      onClick={() => setLicensingSong(song)}
                    >
                      <Handshake className="h-3 w-3" />
                      {song.available_for_covers ? `Covers ${Number(song.cover_royalty_percentage ?? 0)}%` : "Licence covers"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs gap-1"
                      disabled={recalcMetrics.isPending}
                      onClick={() => recalcMetrics.mutate(song.id)}
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh stats
                    </Button>
                  </div>
    </>
  );

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Song Catalog"
      subtitle="All your songs with rehearsal status"
      icon={Music}
      backTo="/hub/music"
      backLabel="Back to Music Hub"
      kpis={[
        { label: "All songs (incl. archived)", value: isLoading || isError ? "—" : stats.total, icon: Music },
        { label: "Avg Quality", value: isLoading || isError ? "—" : stats.avgQuality, icon: Star, tone: stats.avgQuality >= 70 ? "good" : stats.avgQuality >= 40 ? "warn" : "bad" },
        { label: "Genres", value: isLoading || isError ? "—" : stats.genres, icon: Music2 },
      ]}
    >

      {uiV2Class && <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
        <ArtworkFrame scene="vinyl" format="thumbnail" className="h-16 w-16 shrink-0" />
        <div className="min-w-0 flex-1"><p className="text-xs uppercase tracking-wide text-primary">Music / Repertoire</p><h2 className="font-semibold">Song catalogue</h2><p className="text-xs text-muted-foreground">Inspect your songs, rehearsal familiarity and catalogue actions.</p></div>
        <Button size="sm" variant="outline" onClick={() => navigate("/songwriting")}>Writing desk</Button>
      </div>}
      {rehearsalError && <Card role="alert" className="p-3 text-sm">Rehearsal familiarity unavailable. <Button size="sm" variant="outline" onClick={() => void retryFamiliarity()}>Retry</Button></Card>}
      {/* Archive Toggle */}
      <Tabs value={songTab} onValueChange={setSongTab} className="w-full">
        <SummaryTabsList label="SongManager sections" className="grid-cols-2">
          <SummaryTab tab="active" title={<>Active Songs ({songs?.filter(s => !s.archived).length || 0})</>} icon={LayoutGrid} />
          <SummaryTab tab="archived" title={<>Archived ({songs?.filter(s => s.archived).length || 0})</>} icon={Archive} />
        </SummaryTabsList>

        <TabsContent value="active" className="space-y-6">
          {/* Filters */}
          <SongFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            genreFilter={genreFilter}
            onGenreChange={setGenreFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
            availableGenres={availableGenres}
          />
        </TabsContent>

        <TabsContent value="archived" className="space-y-6">
          {/* Filters */}
          <SongFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            genreFilter={genreFilter}
            onGenreChange={setGenreFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
            availableGenres={availableGenres}
          />
        </TabsContent>
      </Tabs>

      {/* Songs Grid */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading your song catalog...
        </div>
      ) : isError ? (<Card role="alert" className="p-6">Your song catalog could not be loaded. <Button variant="outline" onClick={() => void refetch()}>Retry songs</Button></Card>) : filteredSongs.length === 0 ? (
        <Card className="p-12 text-center">
          <Music className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-xl font-semibold mb-2">No songs found</h3>
          <p className="text-muted-foreground mb-4">
            {searchQuery || genreFilter !== "all"
              ? "Try adjusting your filters"
              : "Start creating songs to see them here"}
          </p>
          <Button onClick={() => navigate("/songwriting")}>
            Create Song
          </Button>
        </Card>
      ) : uiV2Class ? (
        <div className="min-w-0 overflow-x-auto rounded-lg border bg-card" tabIndex={0} role="region" aria-label="Song catalogue table">
          <table className="w-full min-w-[620px] text-left text-sm">
            <caption className="sr-only">Filtered songs, quality and rehearsal familiarity</caption>
            <thead className="text-xs uppercase tracking-wide text-muted-foreground">
              <tr>{["Song", "Genre", "Quality", "Familiarity", "Actions"].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {filteredSongs.map(song => {
                const rehearsal = getRehearsalLevel(song.id, song.band_id);
                return <tr key={song.id} className="align-top hover:bg-muted/30">
                  <th scope="row" className="max-w-[220px] p-2 font-normal">
                    <Button variant="link" className="h-auto max-w-full whitespace-normal p-0 text-left font-semibold [overflow-wrap:anywhere]" onClick={() => setSelectedSongId(song.id)}>{song.title}</Button>
                    <p className="text-xs text-muted-foreground">{song.bands?.name || "Solo"} · {song.catalog_status || "Status unavailable"}</p>
                  </th>
                  <td className="p-2">{song.genre || "—"}</td>
                  <td className="p-2 tabular-nums">{song.quality_score ?? "—"}</td>
                  <td className="p-2 text-xs">{rehearsal ? (rehearsal.familiarity_percentage == null ? "Unavailable" : `${rehearsal.familiarity_percentage}%${song.band_id ? "" : " (best band)"}`) : rehearsalLoading ? "Checking" : rehearsalError ? "Unavailable" : "Not recorded"}</td>
                  <td className="w-[200px] p-2">
                    <details className="min-w-0">
                      <summary className="cursor-pointer text-xs font-medium text-primary">Manage song</summary>
                      <div className="mt-2 space-y-2">
                        <p className="text-xs text-muted-foreground">Hype: {song.hype ?? "—"} · Fame: {song.fame ?? "—"} · Popularity: {song.popularity ?? "—"}</p>
                        {song.created_at && Number.isFinite(Date.parse(song.created_at)) && <p className="text-xs text-muted-foreground">Created {format(new Date(song.created_at), "MMM d, yyyy")}</p>}
                        {renderSongActions(song)}
                      </div>
                    </details>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSongs.map((song) => {
            const rehearsal = getRehearsalLevel(song.id, song.band_id);
            return (
              <Card 
                key={song.id} 
                className="p-4 hover:bg-accent/50 cursor-pointer transition-colors"
                onClick={() => setSelectedSongId(song.id)}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold truncate">{song.title}</h3>
                      <p className="text-sm text-muted-foreground truncate">
                        {song.bands?.name || "Solo"}
                      </p>
                    </div>
                    <Badge variant="secondary">{song.genre}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-1">
                      <Star className="h-3 w-3 text-yellow-500" />
                      <span>Quality: {song.quality_score || 0}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Music2 className="h-3 w-3" />
                      <span>
                        {rehearsal 
                          ? `${rehearsal.familiarity_percentage}% familiar${song.band_id ? "" : " (best band)"}`
                          : rehearsalLoading ? "Checking familiarity" : rehearsalError ? "Familiarity unavailable" : "No recorded familiarity"
                        }
                      </span>
                    </div>
                    {(song.hype || 0) > 0 && (
                      <div className="flex items-center gap-1">
                        <Flame className="h-3 w-3 text-orange-500" />
                        <span className="text-orange-500">{song.hype} Hype</span>
                      </div>
                    )}
                    {(song.fame || 0) > 0 && (
                      <div className="flex items-center gap-1">
                        <Star className="h-3 w-3 text-purple-500" />
                        <span className="text-purple-500">{song.fame} Fame</span>
                      </div>
                    )}
                    {(song.popularity || 0) > 0 && (
                      <div className="flex items-center gap-1">
                        <TrendingUp className="h-3 w-3 text-sky-500" />
                        <span className="text-sky-500">{song.popularity} Popularity</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1 col-span-2">
                      <Calendar className="h-3 w-3" />
                      <span>{format(new Date(song.created_at), "MMM d, yyyy")}</span>
                    </div>
                  </div>

                  {rehearsal && (
                    <div className="pt-2 border-t">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-muted-foreground">Rehearsal Progress</span>
                        <span className="font-medium">{rehearsal.familiarity_percentage}%</span>
                      </div>
                      <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-primary transition-all"
                          style={{ width: `${rehearsal.familiarity_percentage}%` }}
                        />
                      </div>
                      {rehearsal.last_rehearsed_at && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Last: {format(new Date(rehearsal.last_rehearsed_at), "MMM d")}
                        </p>
                      )}
                    </div>
                  )}

                  {renderSongActions(song)}


                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Song Detail Dialog */}
      {selectedSongId && (!uiV2Class || songs?.some(song => song.id === selectedSongId)) && (
        <SongDetailDialog
          songId={selectedSongId}
          onClose={() => setSelectedSongId(null)}
        />
      )}

      <SongCoverLicensingDialog
        open={!!licensingSong && (!uiV2Class || !!songs?.some(song => song.id === licensingSong.id))}
        onOpenChange={(open) => !open && setLicensingSong(null)}
        song={licensingSong}
      />

    </FMPageScaffold>
  );
};

export default SongManager;
