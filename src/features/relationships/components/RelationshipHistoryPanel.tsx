import { useState } from "react";
import { useRelationshipInteractions } from "@/hooks/useCharacterRelationships";
import { Button } from "@/components/ui/button";

/** Mounted only for a relationship owned by the current selected character. */
export function RelationshipHistoryPanel({ relationshipId }: { relationshipId: string }) {
  const [open,setOpen]=useState(false);
  const query=useRelationshipInteractions(open ? relationshipId : undefined);
  return <section className="rounded-md border bg-card p-3" aria-label="Recorded interaction history">
    <Button size="sm" variant="outline" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>{open?"Hide history":"Show recent interactions"}</Button>
    {open && <div className="mt-2 space-y-2 text-sm">
      {query.isLoading ? <p role="status">Loading interaction history…</p> : query.isError ? <p role="alert">History unavailable. <Button variant="outline" size="sm" onClick={()=>void query.refetch()}>Retry</Button></p> : !query.data?.length ? <p className="text-muted-foreground">No recorded interactions.</p> : <ul className="divide-y">{query.data.map(event=><li className="py-2" key={event.id}><p className="font-medium capitalize">{event.interaction_type.replace(/_/g," ")}</p>{event.description && <p className="break-words text-muted-foreground">{event.description}</p>}<p className="text-xs text-muted-foreground">{Number.isFinite(Date.parse(event.created_at)) ? new Date(event.created_at).toLocaleString() : "Date unavailable"}</p></li>)}</ul>}
    </div>}
  </section>;
}
