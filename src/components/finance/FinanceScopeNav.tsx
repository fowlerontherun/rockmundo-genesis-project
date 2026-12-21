import { uiV2Class } from "@/config/uiV2";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { Link } from "react-router-dom";
import { Wallet, Users, Building2, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

export function FinanceScopeNav({ current }: { current: "personal" | "band" | "company" | "banking" }) {
  const links = [
    { id: "personal", label: "Personal finances", to: "/finances?tab=personal", icon: Wallet },
    { id: "band", label: "Band treasuries", to: "/finances?tab=bands", icon: Users },
    { id: "company", label: "Company finances", to: "/my-companies?tab=finances", icon: Building2 },
    { id: "banking", label: "Banking", to: "/finance/banking", icon: Landmark },
  ] as const;
  if (uiV2Class) {
    const scenes = {personal:"bank",band:"backstage",company:"office",banking:"bank"} as const;
    return <nav aria-label="Finance scopes" className="grid grid-cols-2 gap-1 lg:grid-cols-4">{links.map(({id,label,to}) => <Link key={id} to={to} aria-current={id === current ? "page" : undefined} className="relative isolate min-h-14 min-w-0 overflow-hidden rounded-md border bg-black p-2 text-xs font-bold text-white flex items-end hover:border-primary aria-[current=page]:border-primary aria-[current=page]:text-primary focus-visible:ring-2 focus-visible:ring-ring"><ArtworkImage scene={scenes[id]} className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="200px" /><span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/75 to-black/20" />{label}</Link>)}</nav>;
  }
  return <nav aria-label="Finance scopes" className="grid grid-cols-2 gap-2 rounded-xl border border-border/60 bg-card p-3 lg:grid-cols-4">
    {links.map(({ id, label, to, icon: Icon }) => <Link key={id} to={to} aria-current={id === current ? "page" : undefined} className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-lg p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", id === current ? "bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/30" : "hover:bg-accent")}><Icon aria-hidden="true" className="h-4 w-4 shrink-0" /><span>{label}</span></Link>)}
  </nav>;
}
