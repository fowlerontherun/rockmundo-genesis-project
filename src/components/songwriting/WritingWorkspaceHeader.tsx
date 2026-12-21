import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { Button } from "@/components/ui/button";
import { NotebookPen } from "lucide-react";

type Props = {
  writingCount: number | null;
  readyCount: number | null;
  catalogueCount: number | null;
  focusTitle?: string;
  onOpenDesk: () => void;
};

/** Presentation only: the page owns its existing queries and mutations. */
export function WritingWorkspaceHeader({ writingCount, readyCount, catalogueCount, focusTitle, onOpenDesk }: Props) {
  const counts = [
    ["In development", writingCount],
    ["Ready to finish", readyCount],
    ["Catalogue", catalogueCount],
  ] as const;
  return (
    <section aria-label="Songwriting studio overview" className="rm-game-panel relative isolate overflow-hidden rounded-lg border bg-card">
      <ArtworkImage scene="writing" className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="(max-width: 640px) 100vw, 720px" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/85 to-black/55" />
      <div className="grid gap-3 p-4 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">Music / Creative studio</p>
          <h2 className="text-xl font-bold">Writing workspace</h2>
          <p className="text-sm text-slate-200">Develop ideas, write with collaborators and finish songs for your catalogue.</p>
          {focusTitle && <p className="break-words text-sm font-medium">On your desk: {focusTitle}</p>}
          <Button size="sm" onClick={onOpenDesk}><NotebookPen className="mr-2 h-4 w-4" />Open writing desk</Button>
        </div>
        <dl className="grid grid-cols-3 gap-1 sm:gap-2">
          {counts.map(([label, count]) => <div key={label} className="min-w-0 rounded border border-white/20 bg-black/70 p-2">
            <dt className="text-xs text-slate-200">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums text-amber-200">{count ?? "—"}</dd>
          </div>)}
        </dl>
      </div>
    </section>
  );
}
