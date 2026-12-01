import { WeeklyCommunityGoal } from "./WeeklyCommunityGoal";
import { communityGoalKey } from "./communityGoal";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Music2, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import type { SongwritingProject } from "@/hooks/useSongwritingData";
import { eligibleSpotlightProjects, spotlightPrompt } from "./weeklySongSpotlight";

interface SpotlightEntry {
  id: string;
  title: string;
  genre: string;
  artist_name: string;
  cheers: number;
  cheered_by_me: boolean;
  mine: boolean;
}

interface SpotlightFeed {
  week_start: string;
  ends_at: string;
  entry_count: number;
  entries: SpotlightEntry[];
}

interface Props {
  profileId?: string | null;
  userId?: string | null;
  projectsLoading?: boolean;
  projects: ReadonlyArray<Pick<SongwritingProject, "id" | "title" | "status">>;
}

export function WeeklySongSpotlight({ profileId, userId, projectsLoading = false, projects }: Props) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState("");
  const [showAll, setShowAll] = useState(false);
  const candidates = eligibleSpotlightProjects(projects);
  const feedKey = ["weekly-song-spotlight", userId];

  const feed = useQuery({
    queryKey: feedKey,
    enabled: Boolean(profileId && userId),
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("get_weekly_song_spotlight");
      if (error) throw error;
      return data as SpotlightFeed;
    },
  });

  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: feedKey }),
    queryClient.invalidateQueries({ queryKey: communityGoalKey(userId) }),
  ]);
  const join = useMutation({
    mutationFn: async (selectedId: string) => {
      const { error } = await (supabase.rpc as any)("join_weekly_song_spotlight", {
        p_profile_id: profileId,
        p_project_id: selectedId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("You're in this week's Song Spotlight!");
      setProjectId("");
      void refresh();
    },
    onError: (error: Error) => toast.error(error.message || "Could not enter the spotlight"),
  });
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase.rpc as any)("leave_weekly_song_spotlight");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Your entry was withdrawn");
      void refresh();
    },
    onError: (error: Error) => toast.error(error.message || "Could not withdraw"),
  });
  const cheer = useMutation({
    mutationFn: async ({ id, selected }: { id: string; selected: boolean }) => {
      const { error } = await (supabase.rpc as any)("set_weekly_song_spotlight_cheer", {
        p_entry_id: id,
        p_cheered: selected,
      });
      if (error) throw error;
    },
    onSuccess: () => void refresh(),
    onError: (error: Error) => toast.error(error.message || "Could not cheer this song"),
  });

  const myEntry = feed.data?.entries.find((entry) => entry.mine);
  const endDate = feed.data?.ends_at
    ? new Date(`${feed.data.ends_at}T00:00:00Z`).toLocaleDateString("en-GB", {
        day: "numeric", month: "short", timeZone: "UTC",
      })
    : null;
  const visibleEntries = showAll ? feed.data?.entries ?? [] : feed.data?.entries.slice(0, 6) ?? [];

  return (
    <Card id="weekly-song-spotlight" className="border-primary/30 bg-primary/5">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Trophy className="h-5 w-5 text-primary" /> Weekly Song Spotlight
          </CardTitle>
          <Badge variant="outline" className="gap-1">
            <Users className="h-3 w-3" /> {feed.data?.entry_count ?? 0} joined
          </Badge>
        </div>
        <CardDescription>
          Share a finished song, discover other players' creations and cheer them on. A new inspiration prompt arrives every Monday.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {feed.isPending && <p className="text-sm text-muted-foreground">Loading this week's songs…</p>}
        {feed.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>The spotlight is temporarily unavailable.</span>
            <Button size="sm" variant="outline" onClick={() => void feed.refetch()}>Try again</Button>
          </div>
        )}
        {feed.data && (
          <>
            <WeeklyCommunityGoal userId={userId} />
            <div className="rounded-md border border-primary/20 bg-background/70 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">This week's inspiration</p>
              <p className="mt-1 font-semibold">{spotlightPrompt(feed.data.week_start)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Prompt optional. Current round ends {endDate}; next theme on Monday (UTC).
              </p>
            </div>

            {myEntry ? (
              <div className="flex flex-col gap-3 rounded-md border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">You're in! {myEntry.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Only your song title, genre and artist name are visible. Your lyrics and audio stay private.
                  </p>
                </div>
                <Button size="sm" variant="outline" disabled={leave.isPending} onClick={() => leave.mutate()}>
                  Withdraw
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {candidates.length ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select value={projectId} onValueChange={setProjectId}>
                      <SelectTrigger className="min-w-0 sm:flex-1" aria-label="Choose a finished song">
                        <SelectValue placeholder="Choose a finished song" />
                      </SelectTrigger>
                      <SelectContent>
                        {candidates.map((project) => (
                          <SelectItem key={project.id} value={project.id}>{project.title}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button disabled={!projectId || join.isPending} onClick={() => join.mutate(projectId)}>
                      <Music2 className="mr-2 h-4 w-4" /> Enter spotlight
                    </Button>
                  </div>
                ) : projectsLoading ? (
                  <p className="text-sm text-muted-foreground">Checking your finished songs…</p>
                ) : (
                  <Button variant="secondary" asChild><Link to="/booking/songwriting">Write your first song</Link></Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Free and optional. Entering shares the selected project's title, genre and artist name with signed-in players.
                  One entry per account each week; you can withdraw at any time.
                </p>
              </div>
            )}

            <section className="space-y-2" aria-label="Community song entries">
              <h3 className="text-sm font-semibold">Songs from the community</h3>
              {!feed.data.entries.length ? (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  No entries yet. Be the first to share a finished song!
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {visibleEntries.map((entry) => (
                    <li key={entry.id} className="flex min-w-0 items-center justify-between gap-3 rounded-md border bg-background p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold" title={entry.title}>{entry.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {entry.artist_name} · {entry.genre}
                        </p>
                      </div>
                      {entry.mine ? (
                        <Badge variant="secondary">Yours</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant={entry.cheered_by_me ? "secondary" : "outline"}
                          disabled={cheer.isPending}
                          aria-label={`${entry.cheered_by_me ? "Remove cheer from" : "Cheer"} ${entry.title}`}
                          onClick={() => cheer.mutate({ id: entry.id, selected: !entry.cheered_by_me })}
                        >
                          <Heart className={`mr-1 h-4 w-4 ${entry.cheered_by_me ? "fill-current" : ""}`} />
                          {entry.cheers}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {(feed.data.entries.length > 6) && (
                <Button size="sm" variant="ghost" onClick={() => setShowAll((value) => !value)}>
                  {showAll ? "Show fewer" : `Show ${feed.data.entries.length - 6} more songs`}
                </Button>
              )}
              <div className="flex flex-wrap gap-3 text-xs">
                <Link className="text-primary underline underline-offset-2" to="/social/messages">Chat with other players</Link>
                <Link className="text-primary underline underline-offset-2" to="/social/players">Find other musicians</Link>
              </div>
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}
