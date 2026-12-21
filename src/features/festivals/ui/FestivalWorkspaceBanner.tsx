import { ArtworkImage } from "@/components/game-art/GameArtwork";
export function FestivalWorkspaceBanner({eyebrow,title,description,metrics}: {
  eyebrow:string; title:string; description:string; metrics?: readonly {label:string;value:string}[];
}) {
  return <section aria-label={title} className="rm-game-panel relative isolate overflow-hidden rounded-lg border bg-card text-white">
    <ArtworkImage scene="festival" className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="(max-width:640px) 100vw, 840px" />
    <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/85 to-black/55" />
    <div className="space-y-3 p-4"><div className="space-y-1"><p className="text-xs font-semibold uppercase tracking-widest text-amber-300">{eyebrow}</p><h2 className="text-xl font-bold break-words">{title}</h2><p className="text-sm text-slate-200">{description}</p></div>
    {metrics?.length ? <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">{metrics.map(metric => <div key={metric.label} className="min-w-0 rounded border border-white/20 bg-black/70 p-2"><dt className="text-xs text-slate-200">{metric.label}</dt><dd className="text-base font-semibold text-amber-200 tabular-nums [overflow-wrap:anywhere]">{metric.value}</dd></div>)}</dl> : null}</div>
  </section>;
}
