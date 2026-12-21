import { uiV2Class } from "@/config/uiV2";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, Headphones, Music2, PenLine, Play, RefreshCw, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ProjectCollaboratorsPanel } from "@/components/songwriting/ProjectCollaboratorsPanel";
import { useGameData } from "@/hooks/useGameData";
import { MobileSongEditor } from "../music/MobileSongEditor";
import { Input } from "@/components/ui/input";
import { SongPlayer } from "@/components/audio/SongPlayer";
import { SongwritingScheduleDialog } from "@/components/songwriting/SongwritingScheduleDialog";
import { MUSIC_GENRES } from "@/data/genres";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useSongwritingData } from "@/hooks/useSongwritingData";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { isActiveWriting, progressPercent, writingStage, type MobileWritingProject } from "../music/musicProgress";
import { buildQuickSongDraft, QUICK_SONG_TITLE_MAX } from "../music/quickSong";
import { useMobileMusicProgress } from "../music/useMobileMusicProgress";

interface RecordedSong { lyrics: string | null; id: string; title: string; genre: string | null; audio_url: string | null; audio_generation_status: string | null; band_id: string | null; created_at: string | null }
const SONG_FIELDS = "id,title,genre,audio_url,audio_generation_status,band_id,created_at,lyrics";

export default function MobileSongs() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userId } = useActiveProfile();
  const { profileId, isProfileLoading, profileError, membership, bandIds, projects } = useMobileMusicProgress();
  const { skills } = useGameData();
  const { createProject } = useSongwritingData(profileId, userId);
  const [playing, setPlaying] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<MobileWritingProject | null>(null);
  const [title, setTitle] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [genre, setGenre] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const songs = useQuery({
    queryKey: ["mobile-recorded-songs", profileId, bandIds],
    enabled: Boolean(profileId) && !membership.isLoading,
    staleTime: 60_000,
    queryFn: async (): Promise<RecordedSong[]> => {
      const own = supabase.from("songs").select(SONG_FIELDS).eq("profile_id", profileId!).eq("status", "recorded")
        .or("archived.is.null,archived.eq.false").order("created_at", { ascending: false }).limit(40);
      const band = bandIds.length ? supabase.from("songs").select(SONG_FIELDS).in("band_id", bandIds).eq("status", "recorded")
        .or("archived.is.null,archived.eq.false").order("created_at", { ascending: false }).limit(40) : null;
      const [ownResult, bandResult] = await Promise.all([own, band]);
      if (ownResult.error) throw ownResult.error;
      if (bandResult?.error) throw bandResult.error;
      const byId = new Map<string, RecordedSong>();
      for (const song of [...(ownResult.data ?? []), ...(bandResult?.data ?? [])] as RecordedSong[]) byId.set(song.id, song);
      return [...byId.values()].sort((a, b) => Number(Boolean(b.audio_url)) - Number(Boolean(a.audio_url)) || (b.created_at ?? "").localeCompare(a.created_at ?? "")).slice(0, 40);
    },
  });

  const drafts = (projects.data ?? []).filter(isActiveWriting);
  const withAudio = (songs.data ?? []).filter((song) => song.audio_url).length;

  const startSong = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createProject.isPending || !profileId) return;
    const result = buildQuickSongDraft(title, genre, skills || {}, lyrics);
    if (!result.draft) { setFormError(result.error ?? "Check the title and genre."); return; }
    setFormError(null);
    try {
      const saved = await createProject.mutateAsync(result.draft);
      setCreatedProjectId(saved.id);
      setTitle(""); setGenre(""); setLyrics("");
      await queryClient.invalidateQueries({ queryKey: ["mobile-music-projects", profileId] });
    } catch {
      setFormError("Your song could not be saved. Check your connection and try again.");
    }
  };

  return <MobilePageShell>
    <div className={uiV2Class ? "flex min-w-0 items-start gap-2" : "flex items-center gap-2"}>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Songs" description="Listen to your recorded songs and keep writing new ones." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh songs" disabled={!profileId || songs.isFetching || projects.isFetching} onClick={() => { void songs.refetch(); void projects.refetch(); }}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : profileError ?
      <MobileErrorState message="Your active character could not be loaded. Try again from the mobile home screen." /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character to hear and write their songs." /></MobileSectionCard> : <>
      <MobileSectionCard title="Listen" subtitle={songs.isSuccess ? `${withAudio} of your ${songs.data.length} most recent recorded ${songs.data.length === 1 ? "song has" : "songs have"} audio.` : "Recorded songs by this character and their current bands."}>
        {songs.isLoading || membership.isLoading ? <SkeletonCard /> : songs.isError ?
          <MobileErrorState message="Your recorded songs could not be loaded." onRetry={() => void songs.refetch()} /> : !songs.data?.length ?
          <EmptyState icon={<Headphones className="h-6 w-6" />} title="No recorded songs yet" message="Finish writing a song and record it in a studio, then come back to listen." /> :
          <ul className="space-y-2" aria-label="Recorded songs">{songs.data.map((song) => <li key={song.id} className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center gap-3">
              <Music2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold [overflow-wrap:anywhere]">{song.title}</p>
                <p className="text-xs text-muted-foreground">{song.genre ?? "Genre not set"} · {song.band_id ? "Band song" : "Solo song"}</p></div>
              {song.audio_url ? <Button variant={playing === song.id ? "default" : "outline"} size="icon" className="min-h-11 min-w-11" aria-label={playing === song.id ? `Close player for ${song.title}` : `Listen to ${song.title}`} aria-expanded={playing === song.id} onClick={() => setPlaying((current) => current === song.id ? null : song.id)}>{playing === song.id ? <X className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button> :
                <MobileStatusBadge>{song.audio_generation_status === "generating" || song.audio_generation_status === "pending" ? "Audio in progress" : "No audio yet"}</MobileStatusBadge>}
            </div>
            {song.lyrics && <details className="text-xs"><summary className="min-h-11 cursor-pointer py-3 font-medium">Lyrics for {song.title}</summary><p className="max-h-64 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere]">{song.lyrics}</p></details>}
            {playing === song.id && song.audio_url && <SongPlayer audioUrl={song.audio_url} songId={song.id} title={song.title} compact showShare={false} />}
          </li>)}</ul>}
      </MobileSectionCard>

      <MobileSectionCard title="Keep writing" subtitle="Book a writing session for a song in progress. It goes on the same schedule as the full game.">
        {projects.isLoading ? <SkeletonCard /> : projects.isError ?
          <MobileErrorState message="Your writing projects could not be loaded." onRetry={() => void projects.refetch()} /> : !drafts.length ?
          <p className="text-sm text-muted-foreground">No songs in progress. Start one below.</p> :
          <ul className="space-y-2" aria-label="Songs in progress">{drafts.slice(0, 10).map((project) => {
            const music = progressPercent(project.music_progress);
            const lyrics = progressPercent(project.lyrics_progress);
            return <li key={project.id} className="space-y-2 rounded-xl border p-3">
              <div className="flex items-start justify-between gap-2"><p className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">{project.title}</p><MobileStatusBadge tone="info">{writingStage(project.status)}</MobileStatusBadge></div>
              <p className="text-xs text-muted-foreground">{music === null ? "Music progress unavailable" : `Music ${music}%`} · {lyrics === null ? "Lyrics progress unavailable" : `Lyrics ${lyrics}%`}</p>
              {project.is_locked ? <p className="text-xs text-amber-700 dark:text-amber-400">A writing session is already booked or still being processed.</p> :
                <Button variant="outline" className="min-h-11 w-full" onClick={() => setScheduling(project)}><CalendarPlus className="mr-2 h-4 w-4" />Book writing session</Button>}
              <Button variant="outline" className={uiV2Class ? "min-h-11 h-auto w-full whitespace-normal [overflow-wrap:anywhere]" : "min-h-11 w-full"} aria-expanded={editing === project.id} onClick={() => setEditing(editing === project.id ? null : project.id)}>Lyrics &amp; co-writers for {project.title}</Button>
              {editing === project.id && <MobileSongEditor key={project.id} project={project} profileId={profileId} userId={userId} bandId={bandIds.length === 1 ? bandIds[0] : undefined} />}
            </li>;
          })}</ul>}
      </MobileSectionCard>

      <MobileSectionCard title="Start a new song" subtitle="Saves a draft you can book writing sessions for. Add lyrics now, then invite co-writers after saving.">
        <form className="space-y-3" onSubmit={startSong} noValidate>
          <div className="space-y-1"><label htmlFor="mobile-song-title" className="text-xs font-medium">Working title</label>
            <Input id="mobile-song-title" className="min-h-11" value={title} maxLength={QUICK_SONG_TITLE_MAX} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Midnight Train" /></div>
          <div className="space-y-1"><label htmlFor="mobile-song-genre" className="text-xs font-medium">Genre</label>
            <select id="mobile-song-genre" className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" value={genre} onChange={(event) => setGenre(event.target.value)}>
              <option value="">Choose a genre</option>
              {MUSIC_GENRES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select></div>
          <div className="space-y-1"><label htmlFor="mobile-new-lyrics" className="text-xs font-medium">Lyrics (optional)</label><Textarea id="mobile-new-lyrics" value={lyrics} onChange={(event) => setLyrics(event.target.value)} className="min-h-32 text-sm" placeholder="Write a verse, chorus or your full lyrics…" /></div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <Button type="submit" className="min-h-11 w-full" disabled={createProject.isPending}><PenLine className="mr-2 h-4 w-4" />{createProject.isPending ? "Saving…" : "Save new song"}</Button>
        </form>
      </MobileSectionCard>
      {createdProjectId && <MobileSectionCard title="Invite co-writers" subtitle="Your draft is saved. Invite a band member or friend; fees and royalties use the same rules as the full game."><ProjectCollaboratorsPanel projectId={createdProjectId} userBandId={bandIds.length === 1 ? bandIds[0] : undefined} /></MobileSectionCard>}
    </>}
    <SongwritingScheduleDialog open={Boolean(scheduling)} onOpenChange={(open) => { if (!open) { setScheduling(null); void projects.refetch(); } }} projectId={scheduling?.id} projectTitle={scheduling?.title} projectStatus={scheduling?.status ?? undefined} profileId={profileId} />
    <p className="px-2 text-xs text-muted-foreground">Studio recording, releases and song sales stay in the full desktop game.</p>
  </MobilePageShell>;
}
