import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { Button } from "@/components/ui/button";
import { Disc3, Mic2 } from "lucide-react";
import type { ProductionMetric } from "./productionPresentation";

export function ProductionWorkspaceHeader({ kind, metrics, context, onPrimaryAction }: {
  kind: "recording" | "release";
  metrics?: readonly ProductionMetric[];
  context?: string;
  onPrimaryAction: () => void;
}) {
  const recording = kind === "recording";
  const Icon = recording ? Mic2 : Disc3;
  return <section aria-label={recording ? "Recording workspace overview" : "Release workspace overview"} className="rm-game-panel relative isolate overflow-hidden rounded-lg border bg-card">
    <ArtworkImage scene={recording ? "studio" : "vinyl"} className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="(max-width: 640px) 100vw, 720px" />
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/80 to-black/50" />
    <div className="grid gap-3 p-4 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div className="min-w-0 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">Music / Production</p>
        <h2 className="text-xl font-bold">{recording ? "Recording studio" : "Release management"}</h2>
        <p className="text-sm text-slate-200">{recording ? "Book studios, record tracks and prepare your masters." : "Plan your catalogue, manufacture formats and distribute your music."}</p>
        {context && <p className="break-words text-xs text-slate-200">{context}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onPrimaryAction}><Icon className="mr-2 h-4 w-4" />{recording ? "Book recording" : "Create release"}</Button>
          <Button asChild size="sm" variant="secondary"><Link to={recording ? "/song-manager" : "/recording-studio"}>{recording ? "Song catalogue" : "Recording studio"}</Link></Button>
        </div>
      </div>
      {metrics ? <dl className="grid grid-cols-3 gap-1 sm:gap-2">
        {metrics.map(metric => <div key={metric.label} className="min-w-0 rounded border border-white/20 bg-black/70 p-2"><dt className="text-xs text-slate-200">{metric.label}</dt><dd className="text-lg font-semibold tabular-nums text-amber-200">{metric.value ?? "—"}</dd></div>)}
      </dl> : <nav aria-label="Release performance workspaces" className="grid gap-1 text-sm">
        {[["Streaming", "/streaming-platforms"], ["Charts", "/music/charts"], ["Music videos", "/music-videos"], ["Promotion", "/media/self-promotion"]].map(([label, to]) => <Link key={to} to={to} className="rounded border border-white/25 bg-black/70 px-3 py-1.5 text-white hover:bg-black">{label} ›</Link>)}
      </nav>}
    </div>
  </section>;
}
