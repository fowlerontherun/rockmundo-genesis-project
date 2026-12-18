import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Disc3, Guitar, ListMusic, Mic2, Music, Plus, Radio, Sparkles, Users } from "lucide-react";

import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import HubLayout from "@/components/hub/HubLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { musicHubNavigation } from "@/config/hubNavigation";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";

const MusicOverview = () => {
  const { profileId, isLoading: profileLoading, error: profileError } = useActiveProfile();
  const [detailsOpen, setDetailsOpen] = useState(false);

  const songsQuery = useQuery({
    queryKey: ["music-overview-songs", profileId],
    enabled: !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!profileId) return [];
      const query = (supabase as any)
        .from("songs")
        .select("id,title,status,genre,quality_score,practice_level,archived,created_at,profile_id");
      const { data, error } = await query.eq("profile_id", profileId).order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return data ?? [];
    },
  });


  const recordingsQuery = useQuery({
    queryKey: ["recording_sessions", profileId, "music-overview"],
    enabled: detailsOpen && !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!profileId) return [];
      const { data, error } = await (supabase as any)
        .from("recording_sessions")
        .select("id,status,scheduled_start,scheduled_end,song_id,songs:songs!recording_sessions_song_id_fkey(title)")
        .eq("profile_id", profileId)
        .order("scheduled_start", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });

  const releasesQuery = useQuery({
    queryKey: ["music-overview-band-releases", profileId],
    enabled: detailsOpen && !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!profileId) return [];
      const { data: memberships, error: membershipError } = await supabase.from("band_members")
        .select("band_id,bands:bands!band_members_band_id_fkey(status)")
        .eq("profile_id", profileId).eq("member_status", "active");
      if (membershipError) throw membershipError;
      const bandIds = [...new Set((memberships ?? []).filter(row => row.bands && row.bands.status !== "disbanded").map(row => row.band_id))];
      if (!bandIds.length) return [];
      const { data, error } = await supabase.from("releases")
        .select("id,title,release_type,release_status,scheduled_release_date,created_at")
        .in("band_id", bandIds)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });

  const stats = useMemo(() => {
    const songs = songsQuery.data ?? [];
    return {
      writing: songs.filter((song) => song.status === "draft" && !song.archived).length,
      completed: songs.filter((song) => ["completed", "recorded", "released"].includes(song.status ?? "") && !song.archived).length,
      needsPractice: songs.filter((song) => Number(song.practice_level ?? 0) < 60 && !song.archived).length,
      higherQuality: songs.filter((song) => Number(song.quality_score ?? 0) >= 50 && !song.archived).length,
    };
  }, [songsQuery.data]);

  const actions = [
    { label: "Write a song", path: "/music/songwriting", icon: Plus },
    { label: "Practice", path: "/music/practice", icon: Guitar, variant: "secondary" as const },
    { label: "Book recording", path: "/music/recording", icon: Disc3, variant: "outline" as const },
    { label: "Create release", path: "/music/releases", icon: Radio, variant: "outline" as const },
  ];

  const isLoading = profileLoading || songsQuery.isLoading;
  const error = profileError || songsQuery.error;

  return (
    <HubLayout
      title="Music"
      description="Move your songs through writing, practice, rehearsal, recording, release and performance."
      icon={Music}
      overviewPath="/music"
      navigation={musicHubNavigation}
      actions={actions}
    >
      {isLoading ? <PageLoadingState title="Loading Music" description="Checking your recent songs." /> : null}
      {error ? (
        <PageErrorState
          title="Music could not be loaded"
          description="Retry to reload your music overview without leaving the hub."
          onRetry={() => {
            void songsQuery.refetch();
          }}
        />
      ) : null}
      {!isLoading && !error && !profileId ? <p className="text-sm text-muted-foreground">Choose an active character to view your music.</p> : null}
      {!isLoading && !error && profileId ? (
        <div className="space-y-4">
          <section aria-label="Music workflow" className="space-y-2">
            <h2 className="text-lg font-semibold">Your creative pipeline</h2>
            <p className="text-xs text-muted-foreground">Song counts reflect your latest 12 songs, not your entire catalogue.</p>
            <OverviewGrid>
              <OverviewPanel title="Songwriting" value={stats.writing} description="Recent drafts" icon={Sparkles} to="/music/songwriting" />
              <OverviewPanel title="Song catalogue" value={stats.completed} description="Recent completed, recorded or released songs" icon={ListMusic} to="/music/songs" />
              <OverviewPanel title="Practice" value={stats.needsPractice} description="Recent songs below 60 practice" icon={Guitar} to="/music/practice" />
              <OverviewPanel title="Rehearsals" description="Prepare your band" icon={Users} to="/music/rehearsals" />
              <OverviewPanel title="Recording" value={stats.higherQuality} description="Recent songs with quality 50+ · not a readiness check" icon={Disc3} to="/music/recording" />
              <OverviewPanel title="Releases" description="Plan and publish your music" icon={Radio} to="/music/releases" />
              <OverviewPanel title="Jam sessions" description="Collaborate with musicians" icon={Mic2} to="/music/jam-sessions" />
              <OverviewPanel title="Setlists" description="Organise live repertoire" icon={ListMusic} to="/music/setlists" />
            </OverviewGrid>
          </section>

          <details onToggle={event => setDetailsOpen(event.currentTarget.open)} className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-medium">Recent songs, recordings and releases</summary>{detailsOpen && <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <WorkflowCard title="Current songs" description="Continue writing or choose songs to practise next." to="/music/songs">
              {(songsQuery.data ?? []).slice(0, 4).map((song) => (
                <li key={song.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="truncate font-medium">{song.title}</span>
                  <Badge variant="outline">{song.status ?? "draft"}</Badge>
                </li>
              ))}
            </WorkflowCard>
            {recordingsQuery.isLoading ? <PageLoadingState title="Loading recordings" /> : recordingsQuery.isError ? <PageErrorState title="Recordings unavailable" description="Retry to load recent recording sessions." onRetry={() => void recordingsQuery.refetch()} /> : <WorkflowCard title="Recording" description="Review recent or booked studio sessions." to="/music/recording">
              {(recordingsQuery.data ?? []).slice(0, 4).map((session: any) => (
                <li key={session.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="truncate font-medium">{session.songs?.title ?? "Studio session"}</span>
                  <Badge variant="secondary">{session.status}</Badge>
                </li>
              ))}
            </WorkflowCard>}
            {releasesQuery.isLoading ? <PageLoadingState title="Loading releases" /> : releasesQuery.isError ? <PageErrorState title="Releases unavailable" description="Retry to load recent releases." onRetry={() => void releasesQuery.refetch()} /> : <WorkflowCard title="Band releases" description="Recent releases from your active band memberships. Solo releases are not included in this summary." to="/music/releases">
              {(releasesQuery.data ?? []).slice(0, 4).map((release) => (
                <li key={release.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="truncate font-medium">{release.title}</span>
                  <Badge>{release.release_status}</Badge>
                </li>
              ))}
            </WorkflowCard>}
          </div>}</details>
        </div>
      ) : null}
    </HubLayout>
  );
};

function WorkflowCard({ title, description, to, children }: { title: string; description: string; to: string; children: ReactNode }) {
  const hasItems = Array.isArray(children) ? children.length > 0 : true;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-2">{hasItems ? children : <li className="text-sm text-muted-foreground">Nothing to show yet.</li>}</ul>
        <Button asChild variant="secondary" size="sm"><Link to={to}>View {title}</Link></Button>
      </CardContent>
    </Card>
  );
}

export default MusicOverview;
