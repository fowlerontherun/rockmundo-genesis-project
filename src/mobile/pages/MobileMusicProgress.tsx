import { uiV2Class } from "@/config/uiV2";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { useState } from "react";
import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { ArrowLeft, Disc3, Mic2, Music2, RefreshCw, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import { MobileStarterJourney } from "../music/MobileStarterJourney";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { combineRecordings, isActiveWriting, progressPercent, writingStage, type MobileWritingProject } from "../music/musicProgress";
import { useMobileMusicProgress } from "../music/useMobileMusicProgress";
import { MobileStreamingPerformance } from "../music/MobileStreamingPerformance";

function dateLabel(value: string | null | undefined): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function ProjectRow({ project }: { project: MobileWritingProject }) {
  const music = progressPercent(project.music_progress);
  const lyrics = progressPercent(project.lyrics_progress);
  return <div className="space-y-1.5 rounded-xl border p-3">
    <div className="flex items-start justify-between gap-2">
      <p className="min-w-0 flex-1 break-words text-sm font-semibold">{project.title}</p>
      <MobileStatusBadge tone={project.status === "converted" ? "success" : isActiveWriting(project) ? "info" : "neutral"}>{writingStage(project.status)}</MobileStatusBadge>
    </div>
    <p className="text-xs text-muted-foreground">
      {music === null ? "Music progress unavailable" : `Music ${music}%`}
      {" · "}
      {lyrics === null ? "Lyrics progress unavailable" : `Lyrics ${lyrics}%`}
    </p>
    {project.sessions_completed !== null && <p className="text-xs text-muted-foreground">{project.sessions_completed} writing sessions completed{project.estimated_sessions != null && project.estimated_sessions > 0 ? ` · ${project.estimated_sessions} estimated` : ""}</p>}
    {project.is_locked && <p className="text-xs text-amber-700 dark:text-amber-400">A writing session is locked or still being processed. Check the desktop editor.</p>}
  </div>;
}

export default function MobileMusicProgress() {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<"writing" | "recording" | "releases" | null>(null);
  const { profileId, isProfileLoading, profileError, membership, bandIds, projects,
    personalRecordings, bandRecordings, releases, refresh } = useMobileMusicProgress();
  const { rewards: starterRewards } = useFirstSongStarterRewards(profileId);
  const writing = (projects.data ?? []).filter(isActiveWriting).slice(0, 5);
  const finished = (projects.data ?? []).filter((project) => !isActiveWriting(project)).slice(0, 3);
  const recordings = combineRecordings(personalRecordings.data ?? [], bandRecordings.data ?? []).slice(0, 6);

  return <MobilePageShell>
    <div className={uiV2Class ? "flex min-w-0 items-start gap-2" : "flex items-center gap-2"}>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Music progress" description="Follow songs, studio sessions and band releases. Create and manage music on desktop." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh music progress" disabled={!profileId || membership.isFetching || projects.isFetching || personalRecordings.isFetching || bandRecordings.isFetching || releases.isFetching || starterRewards.isFetching} onClick={() => { void refresh(); void starterRewards.refetch(); }}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : profileError ?
      <MobileErrorState message="Your active character could not be loaded. Try again." /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Choose a character in the desktop game to see their music progress." /></MobileSectionCard> : <>
      {starterRewards.isError ? <MobileErrorState title="Starter rewards unavailable" message="Your first-song reward status could not be loaded." onRetry={() => void starterRewards.refetch()} /> : starterRewards.data?.eligible && <MobileStarterJourney rewards={starterRewards.data} profileId={profileId} recordings={personalRecordings.data ?? []} />}
      <section aria-label="Music summary" className="space-y-2">
        <h2 className="text-sm font-semibold">Your music at a glance</h2>
        <div className="grid grid-cols-2 gap-2">
          <OverviewPanel title="Writing" icon={Music2} value={projects.isError ? "Unavailable" : projects.isLoading ? "Loading…" : writing.length} description="Active drafts shown below" onClick={() => setExpanded(value => value === "writing" ? null : "writing")} />
          <OverviewPanel title="Recording" icon={Mic2} value={membership.isError || personalRecordings.isError || (bandIds.length > 0 && bandRecordings.isError) ? "Unavailable" : membership.isLoading || personalRecordings.isLoading || (bandIds.length > 0 && bandRecordings.isLoading) ? "Loading…" : recordings.length} description="Recent sessions shown below" onClick={() => setExpanded(value => value === "recording" ? null : "recording")} />
          <OverviewPanel title="Releases" icon={Disc3} value={membership.isError || (bandIds.length > 0 && releases.isError) ? "Unavailable" : membership.isLoading || (bandIds.length > 0 && releases.isLoading) ? "Loading…" : (bandIds.length ? (releases.data ?? []).slice(0, 6).length : 0)} description="Recent band releases shown below" onClick={() => setExpanded(value => value === "releases" ? null : "releases")} />
        </div>
        <p className="text-xs text-muted-foreground">Counts describe the limited recent records displayed here, not lifetime totals.</p>
      </section>
      {!membership.isLoading && !membership.isError && bandIds.length > 0 && <MobileStreamingPerformance key={`${profileId}:${bandIds.join(",")}`} profileId={profileId} bandIds={bandIds} />}
      {uiV2Class && <div className="grid grid-cols-2 gap-2"><Button asChild variant="outline" className="min-h-11 whitespace-normal"><a href="/mobile/songs">Songs & writing</a></Button><Button asChild variant="outline" className="min-h-11 whitespace-normal"><a href="/recording-studio?mobile=0&desktop=off">Full recording studio</a></Button></div>}
      <details open={expanded === "writing"} onToggle={event => { if (event.currentTarget.open) setExpanded("writing"); else setExpanded(current => current === "writing" ? null : current); }} className="rounded-xl border bg-card p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-semibold">{uiV2Class && <ArtworkImage scene="writing" className="mr-2 h-9 w-14 shrink-0 rounded object-cover" sizes="56px" />}Songwriting</summary>
      <MobileSectionCard title="Songwriting" subtitle="Your character's recent projects. Music and lyric percentages are separate, not an overall completion score.">
        {projects.isLoading ? <SkeletonCard /> : projects.isError ?
          <MobileErrorState message="Your writing projects could not be loaded." onRetry={() => void projects.refetch()} /> : !(projects.data?.length) ?
          <EmptyState title="No songwriting projects yet" message="Start your first song in the desktop songwriting studio. Its progress will appear here." /> : <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold"><Music2 className="h-4 w-4 text-primary" />In progress</div>
            {writing.length ? writing.map((project) => <ProjectRow key={project.id} project={project} />) :
              <p className="text-sm text-muted-foreground">No current drafts or writing projects.</p>}
            {finished.length > 0 && <>
              <p className="pt-2 text-sm font-semibold">Recently finished writing</p>
              {finished.map((project) => <ProjectRow key={project.id} project={project} />)}
            </>}
          </div>}
      </MobileSectionCard>
      </details>

      <details open={expanded === "recording"} onToggle={event => { if (event.currentTarget.open) setExpanded("recording"); else setExpanded(current => current === "recording" ? null : current); }} className="rounded-xl border bg-card p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-semibold">{uiV2Class && <ArtworkImage scene="studio" className="mr-2 h-9 w-14 shrink-0 rounded object-cover" sizes="56px" />}Recording sessions</summary>
      <MobileSectionCard title="Recording sessions" subtitle="Your character's sessions and recordings by their current bands. Status is taken from the studio record.">
        {personalRecordings.isLoading || membership.isLoading || (bandIds.length > 0 && bandRecordings.isLoading) ? <SkeletonCard /> : <>
          {(personalRecordings.isError || membership.isError || (bandIds.length > 0 && bandRecordings.isError)) &&
            <MobileErrorState message="Some recording data could not be loaded. This list may be incomplete." onRetry={() => void refresh()} />}
          {!recordings.length ? (personalRecordings.isError || membership.isError || bandRecordings.isError ? null :
            <EmptyState title="No recent recording sessions" message="Studio bookings and completed recordings will appear here when available." />) :
            <div className="space-y-2">{recordings.map((session) => <div key={session.id} className="flex items-start gap-3 rounded-xl border p-3">
              <Mic2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{session.songs?.title ?? "Song not available"}</p>
                <p className="text-xs text-muted-foreground">{dateLabel(session.scheduled_start) ?? "Date not recorded"} · {session.band_id ? "Band recording" : "Character recording"}</p>
              </div>
              <MobileStatusBadge tone={session.status === "completed" ? "success" : session.status === "in_progress" ? "info" : session.status === "failed" ? "warning" : "neutral"}>{session.status.replaceAll("_", " ")}</MobileStatusBadge>
            </div>)}</div>}
        </>}
      </MobileSectionCard>
      </details>

      <details open={expanded === "releases"} onToggle={event => { if (event.currentTarget.open) setExpanded("releases"); else setExpanded(current => current === "releases" ? null : current); }} className="rounded-xl border bg-card p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-semibold">{uiV2Class && <ArtworkImage scene="vinyl" className="mr-2 h-9 w-14 shrink-0 rounded object-cover" sizes="56px" />}Band releases</summary>
      <MobileSectionCard title="Band releases" subtitle="Recent releases belonging to your character's current bands. Solo releases cannot safely be matched to a character here.">
        {membership.isLoading ? <SkeletonCard /> : membership.isError ?
          <MobileErrorState message="Band memberships could not be loaded, so releases cannot be checked." onRetry={() => void membership.refetch()} /> : !bandIds.length ?
          <EmptyState title="No current band" message="Join a band on desktop to track its release milestones here." /> : releases.isLoading ? <SkeletonCard /> : releases.isError ?
          <MobileErrorState message="Band releases could not be loaded." onRetry={() => void releases.refetch()} /> : !releases.data?.length ?
          <EmptyState title="No band releases yet" message="When your band has a planned or published release, it will appear here." /> :
          <div className="space-y-2">{releases.data.slice(0, 6).map((release) => <div key={release.id} className="flex items-start gap-3 rounded-xl border p-3">
            <Disc3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{release.title}</p>
              <p className="text-xs text-muted-foreground">{release.artist_name} · {release.release_type.replaceAll("_", " ")}</p>
              {release.release_status === "manufacturing" && dateLabel(release.manufacturing_complete_at) ?
                <p className="mt-1 text-xs text-muted-foreground">Manufacturing expected: {dateLabel(release.manufacturing_complete_at)}</p> : dateLabel(release.scheduled_release_date) ?
                <p className="mt-1 text-xs text-muted-foreground">{release.release_status === "released" ? "Release date" : "Scheduled release"}: {dateLabel(release.scheduled_release_date)}</p> : null}
            </div>
            <MobileStatusBadge tone={release.release_status === "released" ? "success" : "neutral"}>{release.release_status.replaceAll("_", " ")}</MobileStatusBadge>
          </div>)}</div>}
      </MobileSectionCard>
      </details>
    </>}
    <p className="px-2 text-xs text-muted-foreground"><SlidersHorizontal className="mr-1 inline h-3.5 w-3.5" />Song creation, recording bookings, production choices and release management stay in the full desktop game.</p>
  </MobilePageShell>;
}
