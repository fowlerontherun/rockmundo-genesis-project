import type { PetEnrichment } from "./petEnrichment";

export function PetEnrichmentCard({training}:{training?:PetEnrichment}){
  return <section aria-label="Enrichment training" className="rounded-lg border p-3 space-y-2">
    <h3 className="font-medium">Enrichment training</h3>
    {!training?<p className="text-sm text-muted-foreground">Training progress unavailable — refresh to check.</p>:<>
      {!training.enabled&&<p className="text-sm text-muted-foreground">Enrichment progression is not enabled.</p>}
      <div className="flex flex-wrap justify-between gap-2 text-sm"><span>Confidence</span><span>{training.confidence}/100</span></div>
      <progress aria-label="Confidence" className="w-full" value={training.confidence} max={100}/>
      <p className="text-sm">Progression sessions: {training.sessions}</p>
      {training.enabled&&training.confidence===100?<p className="text-sm">Maximum confidence reached. Ordinary play remains available.</p>:training.enabled&&training.next_progress_at?<p className="text-sm">Next progression window: <time dateTime={training.next_progress_at}>{new Date(training.next_progress_at).toLocaleString()}</time></p>:training.enabled?<p className="text-sm">Eligible ordinary play can build confidence. Housing, feeding and energy checks still apply.</p>:null}
      <p className="text-xs text-muted-foreground">No extra training action or missed-session penalty.</p>
    </>}
  </section>;
}
