import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Disc3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const pattern = /(?:^|\s)\/release\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\s|$)/gi;
export function releaseIdsInChat(text: string) {
  return [...new Set(Array.from(text.matchAll(pattern), m => m[1].toLowerCase()))].slice(0, 2);
}
const fields = "id,title,artist_name,release_type,artwork_url";
type Release = { id: string; title: string; artist_name: string | null; release_type: string; artwork_url: string | null };
export function useChatReleasePreviews(messages: { message: string }[], profileId?: string | null) {
  const ids = [...new Set(messages.flatMap(m => releaseIdsInChat(m.message)))].sort();
  return useQuery({
    queryKey: ["chat-release-previews", profileId, ids],
    enabled: !!profileId && ids.length > 0,
    staleTime: 60000,
    queryFn: async () => {
      const rows: Release[] = [];
      for (let i = 0; i < ids.length; i += 40) {
        const { data, error } = await supabase.from("releases").select(fields).eq("release_status", "released").in("id", ids.slice(i, i + 40));
        if (error) throw error;
        rows.push(...(data ?? []) as Release[]);
      }
      return rows;
    }
  });
}
export function ChatReleaseCards({ text, releases }: { text: string; releases: Release[] }) {
  return <>{releaseIdsInChat(text).map(id => {
    const release = releases.find(r => r.id === id);
    if (!release) return null;
    return <Link key={id} to={`/release/${id}`} className="my-2 flex items-center gap-3 rounded-lg border bg-muted/30 p-2 hover:bg-muted">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
        {release.artwork_url && /^https:\/\//i.test(release.artwork_url) ? <img src={release.artwork_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Disc3 className="h-6 w-6" />}
      </div>
      <div className="min-w-0"><p className="text-[10px] uppercase text-muted-foreground">{release.release_type} · Out now</p><p className="truncate text-sm font-semibold">{release.title}</p><p className="truncate text-xs text-muted-foreground">{release.artist_name}</p><p className="text-xs text-primary">View release</p></div>
    </Link>;
  })}</>;
}
export function ChatReleasePicker({ draft, onChange, profileId }: { draft: string; onChange: (v: string) => void; profileId?: string | null }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["chat-release-picker", profileId, search],
    enabled: open && !!profileId,
    queryFn: async () => {
      let q = supabase.from("releases").select(fields).eq("release_status", "released").order("created_at", { ascending: false }).limit(12);
      if (search.trim()) q = q.ilike("title", "%" + search.trim().replace(/[%_]/g, "") + "%");
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Release[];
    }
  });
  return <div className="px-3 py-1">
    <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Disc3 className="h-4 w-4" /> Share music</button>
    {open && <div className="mt-1 space-y-1 rounded border p-2">
      <input aria-label="Search released music" value={search} onChange={e => setSearch(e.target.value)} maxLength={80} placeholder="Find a single or album" className="w-full rounded border bg-background p-2 text-sm" />
      {query.isLoading ? <p className="text-xs">Loading releases…</p> : query.isError ? <p className="text-xs">Releases unavailable.</p> : !query.data?.length ? <p className="text-xs">No released music found.</p> : <div className="max-h-36 overflow-y-auto">{query.data.map(r => {
        const next = (draft.trimEnd() + " /release/" + r.id).trimStart();
        return <button key={r.id} type="button" disabled={next.length > 500} onClick={() => { onChange(next); setOpen(false); }} className="block w-full truncate rounded px-2 py-2 text-left text-xs hover:bg-muted disabled:opacity-50">{r.title} · {r.artist_name || r.release_type}</button>;
      })}</div>}
    </div>}
  </div>;
}
