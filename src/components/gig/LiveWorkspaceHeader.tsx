import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import type { SceneId } from "@/components/game-art/registry";
import { Button } from "@/components/ui/button";
import type { LiveMetric } from "./livePresentation";

export function LiveWorkspaceHeader({title, description, scene, metrics, actionLabel, onAction, secondaryHref, secondaryLabel, eyebrow = "Band / Live", ariaLabel = "Live performance overview"}: {
  title: string; description: string; scene: SceneId; metrics?: readonly LiveMetric[];
  actionLabel?: string; onAction?: () => void; secondaryHref?: string; secondaryLabel?: string;
  eyebrow?: string; ariaLabel?: string;
}) {
  return <section aria-label={ariaLabel} className="rm-game-panel relative isolate overflow-hidden rounded-lg border bg-card">
    <ArtworkImage scene={scene} className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="(max-width: 640px) 100vw, 720px" />
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/80 to-black/50" />
    <div className="grid gap-3 p-4 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div className="min-w-0 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">{eyebrow}</p>
        <h2 className="break-words text-xl font-bold">{title}</h2>
        <p className="text-sm text-slate-200">{description}</p>
        <div className="flex flex-wrap gap-2">
          {actionLabel && onAction && <Button size="sm" onClick={onAction}>{actionLabel}</Button>}
          {secondaryHref && secondaryLabel && <Button asChild variant="secondary" size="sm"><Link to={secondaryHref}>{secondaryLabel}</Link></Button>}
        </div>
      </div>
      {metrics && <dl className="grid grid-cols-3 gap-1 sm:gap-2">
        {metrics.map(({label,value}) => <div key={label} className="min-w-0 rounded border border-white/20 bg-black/70 p-2"><dt className="text-xs text-slate-200">{label}</dt><dd className="break-words text-lg font-semibold tabular-nums text-amber-200">{typeof value === "number" ? value.toLocaleString() : value ?? "—"}</dd></div>)}
      </dl>}
    </div>
  </section>;
}
