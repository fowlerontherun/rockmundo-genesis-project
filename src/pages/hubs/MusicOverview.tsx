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
import { useGameData } from "@/hooks/useGameData";
import { supabase } from "@/integrations/supabase/client";

const MusicOverview = () => {
  const { profileId } = useActiveProfile();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { profile } = useGameData();
  const userId = profile?.user_id ?? profileId;

  const songsQuery = useQuery({
    queryKey: ["user-songs", profileId, userId],
    enabled: !!profileId || !!userId,
    queryFn: async () => {
      if (!profileId && !userId) return [];
      let query = (supabase as any)
        .from("songs")
        .select("id,title,status,genre,quality_score,practice_level,archived,created_at,profile_id");
      // Scope to the active character; legacy rows without a character fall back to the account.
      if (profileId && userId) query = query.or(`profile_id.eq.${profileId},and(profile_id.is.null,user_id.eq.${userId})`);
      else if (profileId) query = query.eq("profile_id", profileId);
      else query = query.eq("user_id", userId);
      const { data, error } = await query.order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return data ?? [];
    },
  });


  const recordingsQuery = useQuery({
    queryKey: ["recording_sessions", userId, "music-overview"],
    enabled: detailsOpen && !!userId,
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await (supabase as any)
        .from("recording_sessions")
        .select("id,status,scheduled_start,scheduled_end,song_id,songs:songs!recording_sessions_song_id_fkey(title)")
        .eq("user_id", userId)
        .order("scheduled_start", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });

  const releasesQuery = useQuery({
    queryKey: ["releases", profileId, "music-overview"],
    enabled: detailsOpen && !!profileId,
    queryFn: async () => {
      if (!profileId) return [];
      const { data, error } = await (supabase as any)
        .from("releases")
        .select("id,title,release_type,release_status,scheduled_release_date,created_at")
        .eq("user_id", profileId)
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
      recordingReady: songs.filter((song) => Number(song.quality_score ?? 0) >= 50 && !song.archived).length,
    };
  }, [songsQuery.data]);

  const actions = [
    { label: "Write a song", path: "/music/songwriting", icon: Plus },
    { label: "Practice", path: "/music/practice", icon: Guitar, variant: "secondary" as const },
    { label: "Book recording", path: "/music/recording", icon: Disc3, variant: "outline" as const },
    { label: "Create release", path: "/music/releases", icon: Radio, variant: "outline" as const },
  ];

  const isLoading = songsQuery.isLoading;
  const error = songsQuery.error;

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
      {!isLoading && !error ? (
        <div className="space-y-4">
          <section aria-label="Music workflow" className="space-y-2">
            <h2 className="text-lg font-semibold">Your creative pipeline</h2>
            <p className="text-xs text-muted-foreground">Song counts reflect your latest 12 songs, not your entire catalogue.</p>
            <OverviewGrid>
              <OverviewPanel title="Songwriting" value={stats.writing} description="Recent drafts" icon={Sparkles} to="/music/songwriting" />
              <OverviewPanel title="Song catalogue" value={stats.completed} description="Recent completed, recorded or released songs" icon={ListMusic} to="/music/songs" />
              <OverviewPanel title="Practice" value={stats.needsPractice} description="Recent songs below 60 practice" icon={Guitar} to="/music/practice" />
              <OverviewPanel title="Rehearsals" description="Prepare your band" icon={Users} to="/music/rehearsals" />
              <OverviewPanel title="Recording" value={stats.recordingReady} description="Recent songs with quality score 50 or above" icon={Disc3} to="/music/recording" />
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
            {releasesQuery.isLoading ? <PageLoadingState title="Loading releases" /> : releasesQuery.isError ? <PageErrorState title="Releases unavailable" description="Retry to load recent releases." onRetry={() => void releasesQuery.refetch()} /> : <WorkflowCard title="Releases" description="Check recent drafts, planned releases and live releases." to="/music/releases">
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
