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
    <nav aria-label="Music workflow" className="rounded-lg border bg-card p-2">
      <p className="px-2 pb-2 text-xs text-muted-foreground">Music workflow · jump to any stage</p>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 xl:grid-cols-6">
        {MUSIC_WORKFLOW.map(({ id, label, path, icon: Icon }) => (
          <Link key={id} to={path} aria-current={current === id ? "page" : undefined}
            className={cn("flex min-w-0 items-center gap-2 rounded-md px-2 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", current === id ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="break-words">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
