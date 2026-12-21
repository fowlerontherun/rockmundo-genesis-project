import { uiV2Class } from "@/config/uiV2";
import { Link } from "react-router-dom";
import { User, GraduationCap, Sparkles, TrendingUp, Heart, Backpack } from "lucide-react";
import { cn } from "@/lib/utils";

export const CHARACTER_DEVELOPMENT_LINKS = [
  { id: "character", label: "Character", path: "/character", icon: User },
  { id: "education", label: "Learning", path: "/education", icon: GraduationCap },
  { id: "skills", label: "Skills & attributes", path: "/skills", icon: Sparkles },
  { id: "progression", label: "XP & progression", path: "/progression", icon: TrendingUp },
  { id: "wellness", label: "Wellness", path: "/wellness", icon: Heart },
  { id: "inventory", label: "Inventory", path: "/inventory", icon: Backpack },
] as const;

export function CharacterDevelopmentNav({ current }: { current: typeof CHARACTER_DEVELOPMENT_LINKS[number]["id"] }) {
  if (uiV2Class && (current === "wellness" || current === "inventory")) {
    return <nav aria-label="Character development" className="flex flex-wrap gap-x-4 text-xs text-primary">
      {CHARACTER_DEVELOPMENT_LINKS.filter(link => ["skills","education","progression"].includes(link.id)).map(link =>
        <Link className="py-2 hover:underline" key={link.id} to={link.path}>{link.label}</Link>)}
    </nav>;
  }
  return <nav aria-label="Character development" className="rounded-xl border border-border/60 bg-card p-3">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {CHARACTER_DEVELOPMENT_LINKS.map(({ id, label, path, icon: Icon }) => <Link key={id} to={path} aria-current={current === id ? "page" : undefined} className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-lg p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", current === id ? "bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/30" : "text-muted-foreground hover:bg-accent hover:text-foreground")}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="break-words">{label}</span></Link>)}
    </div>
  </nav>;
}
