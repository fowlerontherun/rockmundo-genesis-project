import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OverviewGrid } from "@/components/hub/OverviewPanel";

export type HomePanel = { id: string; label: string; content: ReactNode };
type Preference = { id: string; visible: boolean };

export function normalizeHomeLayout(raw: unknown, ids: readonly string[]): Preference[] {
  const result: Preference[] = [];
  const remaining = new Set(ids);
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry.id !== "string" || typeof entry.visible !== "boolean" || !remaining.has(entry.id)) continue;
      result.push({ id: entry.id, visible: entry.visible });
      remaining.delete(entry.id);
    }
  }
  for (const id of remaining) result.push({ id, visible: true });
  return result;
}

export function PersonalisedOverview({ accountId, panels }: { accountId?: string; panels: HomePanel[] }) {
  const key = accountId ? `rm-home-overview:v1:${accountId}` : null;
  const ids = panels.map(panel => panel.id);
  const defaults = () => normalizeHomeLayout(null, ids);
  const [saved, setSaved] = useState<Preference[]>(() => {
    try { return normalizeHomeLayout(key ? JSON.parse(localStorage.getItem(key) ?? "null") : null, ids); }
    catch { return defaults(); }
  });
  const [draft, setDraft] = useState<Preference[] | null>(null);
  const [storageError, setStorageError] = useState(false);
  const layout = normalizeHomeLayout(saved, ids);
  const byId = new Map(panels.map(panel => [panel.id, panel]));
  const move = (index: number, offset: number) => setDraft(current => {
    if (!current || index + offset < 0 || index + offset >= current.length) return current;
    const next = [...current];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    return next;
  });
  const save = () => {
    if (!draft) return;
    const next = normalizeHomeLayout(draft, ids);
    setSaved(next);
    try { if (key) localStorage.setItem(key, JSON.stringify(next)); setStorageError(!key); }
    catch { setStorageError(true); }
    setDraft(null);
  };

  return <section aria-labelledby="dashboard-overview-heading" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="dashboard-overview-heading" className="text-lg font-semibold">Your overview</h2>
      <Button type="button" size="sm" variant="outline" aria-expanded={draft !== null} onClick={() => setDraft(draft ? null : layout)}>
        <Settings2 className="mr-2 h-4 w-4" />{draft ? "Cancel editing" : "Customise"}
      </Button>
    </div>
    {draft && <div className="space-y-3 rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">Choose and order your overview panels. Essential alerts and other dashboard sections are unaffected.</p>
      <div className="space-y-1">
        {draft.map((item, index) => {
          const label = byId.get(item.id)?.label ?? item.id;
          return <div key={item.id} className="flex items-center gap-2 rounded-md border p-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm"><input type="checkbox" checked={item.visible} onChange={e => setDraft(current => current?.map(p => p.id === item.id ? { ...p, visible: e.target.checked } : p) ?? null)} />{label}</label>
            <Button type="button" size="icon" variant="ghost" disabled={index === 0} aria-label={`Move ${label} up`} onClick={() => move(index, -1)}><ArrowUp className="h-4 w-4" /></Button>
            <Button type="button" size="icon" variant="ghost" disabled={index === draft.length - 1} aria-label={`Move ${label} down`} onClick={() => move(index, 1)}><ArrowDown className="h-4 w-4" /></Button>
          </div>;
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={save}>Save layout</Button>
        <Button type="button" variant="outline" onClick={() => setDraft(defaults())}>Reset to defaults</Button>
        <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
      </div>
    </div>}
    {storageError && <p role="status" className="text-sm text-muted-foreground">Layout changed for this session, but could not be saved on this device.</p>}
    {layout.some(item => item.visible) ? <OverviewGrid>{layout.filter(item => item.visible).map(item => <div key={item.id} className="grid min-w-0">{byId.get(item.id)?.content}</div>)}</OverviewGrid> : <p className="rounded-lg border p-4 text-sm text-muted-foreground">All overview panels are hidden. Select Customise to restore them.</p>}
  </section>;
}
