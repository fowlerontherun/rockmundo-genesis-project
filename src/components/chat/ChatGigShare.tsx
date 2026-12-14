import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const pattern = /(?:^|\s)\/gigs\/live\?gig=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\s|$)/gi;
export const gigIdsInChat = (text: string) => [...new Set(Array.from(text.matchAll(pattern), m => m[1].toLowerCase()))].slice(0, 2);
const fields = "id,status,scheduled_date,band:bands!gigs_band_id_fkey(id,name),venue:venues!gigs_venue_id_fkey(name,cities:city_id(name))";
type Gig = { id: string; status: string; scheduled_date: string; band: { id: string; name: string } | null; venue: { name: string; cities: { name: string } | null } | null };
const db = supabase as any;
export function useChatGigPreviews(messages: { message: string }[], profileId?: string | null) {
  const ids = [...new Set(messages.flatMap(m => gigIdsInChat(m.message)))].sort();
  return useQuery({
    queryKey: ["chat-gig-previews", profileId, ids], enabled: !!profileId && ids.length > 0,
    refetchInterval: 30000,
    queryFn: async () => {
      const rows: Gig[] = [];
      for (let i = 0; i < ids.length; i += 40) {
        const { data, error } = await db.from("gigs").select(fields).in("id", ids.slice(i, i + 40)).in("status", ["scheduled","in_progress","completed","cancelled"]);
        if (error) throw error;
        rows.push(...(data ?? []));
      }
      return rows;
    }
  });
}
export function ChatGigCards({ text, gigs }: { text: string; gigs: Gig[] }) {
  return <>{gigIdsInChat(text).map(id => {
    const gig = gigs.find(g => g.id === id);
    if (!gig) return null;
    const live = gig.status === "in_progress";
    const status = live ? "Live now" : gig.status === "scheduled" ? "Upcoming gig" : gig.status;
    return <Link key={id} to={`/gigs/live?gig=${id}`} className="my-2 flex items-center gap-3 rounded-lg border bg-muted/30 p-2 hover:bg-muted">
      <CalendarDays className="h-8 w-8 shrink-0 text-primary" />
      <div className="min-w-0"><p className="text-[10px] uppercase text-muted-foreground">{status}</p><p className="truncate font-semibold text-sm">{gig.band?.name ?? "Band"}</p><p className="text-xs">{gig.venue?.name}{gig.venue?.cities?.name ? ", " + gig.venue.cities.name : ""}</p><time className="text-xs text-muted-foreground" dateTime={gig.scheduled_date}>{new Date(gig.scheduled_date).toLocaleString()}</time><p className="text-xs text-primary">{live ? "View live show" : "View event"}</p></div>
    </Link>;
  })}</>;
}
export function ChatGigPicker({ draft, onChange, profileId }: { draft: string; onChange: (v: string) => void; profileId?: string | null }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["chat-gig-picker", profileId], enabled: open && !!profileId,
    queryFn: async () => {
      const { data, error } = await db.from("gigs").select(fields).in("status", ["scheduled","in_progress"]).gte("scheduled_date", new Date(Date.now()-86400000).toISOString()).order("scheduled_date").limit(20);
      if (error) throw error;
      return (data ?? []) as Gig[];
    }
  });
  return <div className="px-3 py-1"><button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><CalendarDays className="h-4 w-4" /> Share gig</button>
    {open && <div className="mt-1 max-h-36 overflow-y-auto rounded border p-2">
      {query.isLoading ? <p className="text-xs">Loading gigs…</p> : query.isError ? <p className="text-xs">Gigs unavailable.</p> : !query.data?.length ? <p className="text-xs">No upcoming gigs found.</p> : query.data.map(g => {
        const next = (draft.trimEnd() + " /gigs/live?gig=" + g.id).trimStart();
        return <button key={g.id} type="button" disabled={next.length > 500} onClick={() => { onChange(next); setOpen(false); }} className="block w-full truncate rounded px-2 py-2 text-left text-xs hover:bg-muted disabled:opacity-50">{g.band?.name} · {g.venue?.name} · {new Date(g.scheduled_date).toLocaleDateString()}</button>;
      })}
    </div>}
  </div>;
}
