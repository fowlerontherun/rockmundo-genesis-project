import { uiV2Class } from "@/config/uiV2";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { Link } from "react-router-dom";
import { Globe, MapPin, Plane, Building2, Calendar, Radio, Music2 } from "lucide-react";
import { cn } from "@/lib/utils";
const links = [
  { id: "map", label: "World map", to: "/world-map", icon: Globe },
  { id: "cities", label: "Cities", to: "/cities", icon: MapPin },
  { id: "travel", label: "Travel", to: "/travel", icon: Plane },
  { id: "venues", label: "Venues", to: "/venues", icon: Building2 },
  { id: "events", label: "Events", to: "/major-events", icon: Calendar },
  { id: "festivals", label: "Festivals", to: "/world/festivals", icon: Music2 },
  { id: "media", label: "Media", to: "/media", icon: Radio },
] as const;
export function WorldDiscoveryNav({ current }: { current: typeof links[number]["id"] }) {
  if (uiV2Class) { const scenes = {map:"city",cities:"city",travel:"airport",venues:"theatre",events:"arena",festivals:"festival",media:"newsroom"} as const; return <nav aria-label="World discovery" className="grid grid-cols-2 gap-1 sm:grid-cols-4 2xl:grid-cols-7">{links.map(({id,label,to}) => <Link key={id} to={to} aria-current={id === current ? "page" : undefined} className="relative isolate flex min-h-12 items-end overflow-hidden rounded-md border bg-black p-2 text-xs font-bold text-white hover:border-primary aria-[current=page]:border-primary aria-[current=page]:text-primary focus-visible:ring-2 focus-visible:ring-ring"><ArtworkImage scene={scenes[id]} className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="200px" /><span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/75 to-black/20" />{label}</Link>)}</nav>; }
  return <nav aria-label="World discovery" className="grid grid-cols-2 gap-2 rounded-xl border border-border/60 bg-card p-3 sm:grid-cols-4 2xl:grid-cols-7">
    {links.map(({ id, label, to, icon: Icon }) => <Link key={id} to={to} aria-current={id === current ? "page" : undefined} className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-lg p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", id === current ? "bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/30" : "text-muted-foreground hover:bg-accent hover:text-foreground")}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}</Link>)}
  </nav>;
}
