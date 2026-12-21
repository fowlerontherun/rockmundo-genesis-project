import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import type { SceneId } from "@/components/game-art/registry";
import { Button } from "@/components/ui/button";

export function CareerFinanceHeader({title,scene,description,metrics,links,eyebrow = "Career / Management"}: {
  title: string; scene: SceneId; description: string; eyebrow?: string;
  metrics?: readonly {label:string;value:number|string}[];
  links?: readonly {label:string;to:string}[];
}) {
  return <section aria-label={title} className="rm-game-panel relative isolate overflow-hidden rounded-lg border bg-card">
    <ArtworkImage scene={scene} className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="(max-width:640px) 100vw, 720px" />
    <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/85 to-black/55" />
    <div className="grid gap-3 p-4 text-white">
      <div className="min-w-0 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">{eyebrow}</p>
        <h2 className="break-words text-xl font-bold">{title}</h2>
        <p className="text-sm text-slate-200">{description}</p>
        {links?.length ? <div className="flex flex-wrap gap-2">{links.map(link => <Button key={link.to} asChild size="sm" variant="secondary"><Link to={link.to}>{link.label}</Link></Button>)}</div> : null}
      </div>
      {metrics?.length ? <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">{metrics.map(metric => <div key={metric.label} className="min-w-0 rounded border border-white/20 bg-black/70 p-2"><dt className="text-xs text-slate-200">{metric.label}</dt><dd className="text-lg font-semibold tabular-nums text-amber-200 [overflow-wrap:anywhere]">{typeof metric.value === "number" ? metric.value.toLocaleString() : metric.value}</dd></div>)}</dl> : null}
    </div>
  </section>;
}
