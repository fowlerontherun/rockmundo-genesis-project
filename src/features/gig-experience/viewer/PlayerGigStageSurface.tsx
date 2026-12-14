import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { StorySnapshot } from "./engine/StoryEngine";
import { formatTime } from "./GigViewerTimeline";

interface PlayerGigStageSurfaceProps {
  canvas: ReactNode;
  controls: ReactNode;
  timeline?: ReactNode;
  snapshot: StorySnapshot;
  songCount: number;
  fullscreen: boolean;
}

export function PlayerGigStageSurface({
  canvas,
  controls,
  timeline,
  snapshot,
  songCount,
  fullscreen,
}: PlayerGigStageSurfaceProps) {
  const [cinema, setCinema] = useState(false);
  const song = snapshot.song;
  const songDuration = song ? song.elapsedMs + song.remainingMs : 0;
  const progress = song ? Math.min(100, Math.round((song.elapsedMs / Math.max(1, songDuration)) * 100)) : 0;

  return (
    <div
      className={fullscreen
        ? "flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-slate-950 text-white"
        : "flex h-[min(48rem,80dvh)] min-h-[28rem] w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950 text-white shadow-2xl"}
      role={fullscreen ? "dialog" : "region"}
      aria-modal={fullscreen || undefined}
      aria-label="Player gig stage view"
      data-player-stage-view
      data-fullscreen={fullscreen}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden" data-player-stage-viewport>
        {canvas}
        <Button variant="secondary" size="sm" className="absolute bottom-3 left-3 z-20" onClick={() => setCinema(value => !value)} aria-pressed={cinema}>{cinema ? "Show controls" : "Hide controls"}</Button>
      </div>

      <div hidden={cinema} className="max-h-[36dvh] shrink-0 overflow-y-auto border-t border-white/10 bg-slate-950/95 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:pt-2">
        <div className="mx-auto max-w-7xl">
          <div className="min-w-0" aria-live="polite">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold drop-shadow sm:text-lg">
                  {song?.title ?? "The band is taking the stage"}
                </p>
                <p className="text-xs text-white/75 sm:text-sm">
                  {song ? `${song.itemType === "performance_item" ? "Performance item" : "Song"} ${song.position} of ${songCount}` : "Live stage performance"}
                </p>
              </div>
              <p className="shrink-0 text-sm font-medium tabular-nums text-white/85 sm:text-base">
                {formatTime(song?.elapsedMs ?? 0)} / {formatTime(songDuration)}
              </p>
            </div>
            <Progress
              value={progress}
              aria-label="Current song progress"
              className="mt-2 h-1.5 bg-white/20 sm:h-2"
            />
          </div>

          {snapshot.activeCommentary.length > 0 && <p className="mt-2 text-sm text-white/80" role="status">{snapshot.activeCommentary.at(-1)?.text}</p>}
          <div className="mt-2 rounded-lg bg-background text-foreground">
            {controls}
          </div>
          {timeline && <details className="mt-2 rounded-lg bg-background p-2 text-foreground"><summary className="cursor-pointer text-sm font-medium">Performance timeline & commentary</summary><div className="mt-3">{timeline}</div></details>}
        </div>
      </div>
    </div>
  );
}
