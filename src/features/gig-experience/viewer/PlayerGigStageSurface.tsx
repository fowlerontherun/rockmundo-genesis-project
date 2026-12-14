import { resolveGigViewerShortcut, type GigViewerShortcut } from "./gigViewerShortcuts";
import { useEffect, useState, type ReactNode } from "react";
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
  playing?: boolean;
  onShortcut?: (action: GigViewerShortcut) => void;
}

export function PlayerGigStageSurface({
  canvas,
  controls,
  timeline,
  snapshot,
  songCount,
  fullscreen,
  playing = false,
  onShortcut,
}: PlayerGigStageSurfaceProps) {
  const [cinema, setCinema] = useState(false);
  const [autoHide, setAutoHide] = useState(false);
  const [activity, setActivity] = useState(0);
  const [interacting, setInteracting] = useState(false);
  useEffect(() => {
    if (!autoHide || !playing || interacting || cinema) return;
    const timer = window.setTimeout(() => setCinema(true), 5000);
    return () => window.clearTimeout(timer);
  }, [autoHide, playing, interacting, cinema, activity]);
  useEffect(() => { if (!playing && autoHide) setCinema(false); }, [playing, autoHide]);
  const reveal = () => { setCinema(false); setActivity(value => value + 1); };
  const song = snapshot.song;
  const songDuration = song ? song.elapsedMs + song.remainingMs : 0;
  const progress = song ? Math.min(100, Math.round((song.elapsedMs / Math.max(1, songDuration)) * 100)) : 0;

  return (
    <div
      className={fullscreen
        ? "flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-slate-950 text-white landscape:max-lg:flex-row"
        : "flex h-[min(48rem,80dvh)] min-h-[28rem] w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950 text-white shadow-2xl"}
      role={fullscreen ? "dialog" : "region"}
      aria-modal={fullscreen || undefined}
      aria-label="Player gig stage view"
      tabIndex={0}
      onKeyDown={event => {
        const target = event.target as HTMLElement;
        const action = resolveGigViewerShortcut(event, !!target.closest("button,input,select,textarea,summary,a,[contenteditable=true],[role=slider],[role=switch]"));
        if (!action) return;
        event.preventDefault();
        if (action === "cinema") setCinema(value => !value);
        else onShortcut?.(action);
      }}
      data-player-stage-view
      data-fullscreen={fullscreen}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden" data-player-stage-viewport onPointerDown={() => { if (autoHide) reveal(); }}>
        {canvas}
        <Button variant="secondary" size="sm" className="absolute bottom-3 left-3 z-20" onClick={event => { event.stopPropagation(); if (cinema) reveal(); else setCinema(true); }} onPointerDown={event => event.stopPropagation()} aria-pressed={cinema}>{cinema ? "Show controls" : "Hide controls"}</Button>
      </div>

      <div hidden={cinema} onPointerEnter={() => setInteracting(true)} onPointerLeave={() => { setInteracting(false); setActivity(value => value + 1); }} onFocusCapture={() => setInteracting(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }} className="max-h-[36dvh] landscape:max-lg:max-h-full landscape:max-lg:w-[min(34vw,20rem)] landscape:max-lg:border-l landscape:max-lg:border-t-0 shrink-0 overflow-y-auto border-t border-white/10 bg-slate-950/95 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:pt-2">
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
            <label className="flex items-center gap-2 px-2 pb-2 text-xs"><input type="checkbox" checked={autoHide} onChange={event => { setAutoHide(event.target.checked); reveal(); }} /> Auto-hide controls during playback</label>
            <details className="px-2 pb-2 text-xs"><summary className="cursor-pointer">Keyboard shortcuts</summary><p className="mt-1">Space / K: Play or pause · ← / →: Songs · C: Camera · H: Cinema · F: Fullscreen</p></details>
          </div>
          {timeline && <details className="mt-2 rounded-lg bg-background p-2 text-foreground"><summary className="cursor-pointer text-sm font-medium">Performance timeline & commentary</summary><div className="mt-3">{timeline}</div></details>}
        </div>
      </div>
    </div>
  );
}
