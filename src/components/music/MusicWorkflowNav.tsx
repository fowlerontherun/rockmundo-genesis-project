import { Link } from "react-router-dom";
import { PenLine, Guitar, Disc3, Package, Megaphone, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

export const MUSIC_WORKFLOW = [
  { id: "write", label: "Write", path: "/songwriting", icon: PenLine },
  { id: "rehearse", label: "Rehearse", path: "/rehearsals", icon: Guitar },
  { id: "record", label: "Record", path: "/recording-studio", icon: Disc3 },
  { id: "release", label: "Release", path: "/release-manager", icon: Package },
  { id: "promote", label: "Promote", path: "/media/self-promotion", icon: Megaphone },
  { id: "charts", label: "Charts", path: "/music/charts", icon: BarChart3 },
] as const;

export function MusicWorkflowNav({ current }: { current: typeof MUSIC_WORKFLOW[number]["id"] }) {
  return (
    <nav aria-label="Music workflow" className="rounded-xl border border-border/60 bg-card p-3">
      <p className="px-2 pb-2 text-xs text-muted-foreground">Your music journey · open any workspace</p>
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {MUSIC_WORKFLOW.map(({ id, label, path, icon: Icon }, index) => (
          <Link key={id} to={path} aria-current={current === id ? "page" : undefined}
            className={cn("flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", current === id ? "bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/30" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
            <span className="flex items-center gap-1.5"><span className="text-[10px] tabular-nums text-muted-foreground">{index + 1}</span><Icon className="h-5 w-5 shrink-0" aria-hidden="true" /></span>
            <span className="break-words text-center">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
