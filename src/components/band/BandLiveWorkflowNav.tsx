import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { uiV2Class } from "@/config/uiV2";
import { Link } from "react-router-dom";
import { Users, Guitar, ListMusic, Ticket, Map, Truck, Plane } from "lucide-react";
import { cn } from "@/lib/utils";

export const BAND_LIVE_LINKS = [
  { id: "band", label: "Band", path: "/band", icon: Users },
  { id: "rehearse", label: "Rehearsals", path: "/rehearsals", icon: Guitar },
  { id: "setlists", label: "Setlists", path: "/setlists", icon: ListMusic },
  { id: "gigs", label: "Gigs", path: "/gigs?tab=upcoming", icon: Ticket },
  { id: "tours", label: "Tours", path: "/tour-manager", icon: Map },
  { id: "crew", label: "Equipment & crew", path: "/band-crew", icon: Truck },
  { id: "travel", label: "Travel", path: "/travel", icon: Plane },
] as const;

export function BandLiveWorkflowNav({
  current,
}: {
  current: (typeof BAND_LIVE_LINKS)[number]["id"] | "equipment";
}) {
  if (uiV2Class) {
    const links = [
      ...BAND_LIVE_LINKS,
      { id: "equipment", path: "/stage-equipment", label: "Equipment" } as const,
    ];
    const scenes = {
      equipment: "workshop",
      band: "backstage",
      rehearse: "rehearsal",
      setlists: "writing",
      gigs: "club",
      tours: "coach",
      crew: "soundcheck",
      travel: "airport",
    } as const;
    return (
      <nav aria-label="Band and live shortcuts" className="rm-ui-v2 grid grid-cols-4 gap-1 xl:grid-cols-8">
        {links.map(({ id, label, path }) => (
          <Link
            key={id}
            to={path}
            aria-current={current === id ? "page" : undefined}
            className="relative isolate flex min-h-12 min-w-0 items-end [overflow-wrap:anywhere] overflow-hidden rounded-md border bg-black px-2 py-1.5 text-xs font-bold text-white hover:border-primary aria-[current=page]:border-primary aria-[current=page]:text-primary"
          >
            <ArtworkImage scene={scenes[id]} className="absolute inset-0 -z-20 h-full w-full object-cover" />
            <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/60 to-black/10" />
            {id === "crew" ? "Crew" : label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Band and live shortcuts" className="rounded-xl border border-border/60 bg-card p-3">
      <p className="mb-2 text-xs text-muted-foreground">Band & live workspace</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {BAND_LIVE_LINKS.map(({ id, label, path, icon: Icon }) => (
          <Link
            key={id}
            to={path}
            aria-current={current === id ? "page" : undefined}
            className={cn(
              "flex min-h-14 min-w-0 items-center gap-2 rounded-lg p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              current === id
                ? "bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/30"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="break-words">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
