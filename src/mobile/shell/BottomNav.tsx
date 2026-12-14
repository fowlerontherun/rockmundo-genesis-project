import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Music2, Sparkles, MessageSquare } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { getMobileRouteMeta } from "@/mobile/routeRegistry";
import { FabMenu } from "./FabMenu";

export const mobilePrimaryNavItems = [
  { to: "/mobile", label: "Today", icon: CalendarDays, destination: "schedule" as const },
  { to: "/mobile/music-progress", label: "Music", icon: Music2, destination: "music" as const },
  { to: "/mobile/progression", label: "Career", icon: Sparkles, destination: "career" as const },
  { to: "/mobile/chat", label: "Social", icon: MessageSquare, destination: "social" as const },
];

export function getCompanionNavSection(pathname: string) {
  if (["/mobile/music-progress", "/mobile/band", "/mobile/gig-day", "/mobile/results"].includes(pathname)) return "music";
  const meta = getMobileRouteMeta(pathname);
  if (meta?.section === "education" || meta?.section === "progression") return "career";
  if (meta?.section === "chat" || meta?.section === "inbox" || pathname === "/mobile/share") return "social";
  if (pathname === "/mobile" || pathname === "/mobile/alerts") return "schedule";
  return "more";
}

export const BottomNav = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const activeDestination = getCompanionNavSection(location.pathname);
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-background/95 backdrop-blur border-t border-border" style={{ paddingBottom: "var(--m-safe-b)" }} aria-label={t("playerControls.primary")}>
      <ul className="flex items-stretch" style={{ height: "var(--m-nav-h)" }}>
        {mobilePrimaryNavItems.map(({ to, label, icon: Icon, destination }) => (
          <li key={to} className="min-w-0 flex-1">
            <Link to={to} aria-current={activeDestination === destination ? (location.pathname === to ? "page" : "location") : undefined} className={cn("h-full w-full flex flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary", activeDestination === destination ? "text-primary" : "text-muted-foreground")}>
              <span className={cn("flex h-8 w-12 items-center justify-center rounded-xl", activeDestination === destination && "bg-primary/15")}><Icon aria-hidden="true" className="h-5 w-5 shrink-0" /></span>
              <span className="max-w-full break-words text-center leading-tight">{label}</span>
            </Link>
          </li>
        ))}
        <li className="min-w-0 flex-1"><FabMenu active={activeDestination === "more"} /></li>
      </ul>
    </nav>
  );
};
