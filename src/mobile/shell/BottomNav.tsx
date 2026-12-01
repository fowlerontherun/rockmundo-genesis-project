import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Inbox, MessageSquare, Sparkles, GraduationCap } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { getMobileRouteMeta } from "@/mobile/routeRegistry";

export const mobilePrimaryNavItems = [
  { to: "/mobile", label: "Schedule", icon: CalendarDays, exact: true, destination: "schedule" as const },
  { to: "/mobile/inbox", label: "Inbox", icon: Inbox, destination: "inbox" as const },
  { to: "/mobile/chat", label: "Chat", icon: MessageSquare, destination: "chat" as const },
  { to: "/mobile/progression", label: "XP / AP", icon: Sparkles, destination: "progression" as const },
  { to: "/mobile/education", label: "Education", icon: GraduationCap, destination: "education" as const },
];

export const BottomNav = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const activeDestination = getMobileRouteMeta(location.pathname)?.bottomNav;
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-background/95 backdrop-blur border-t border-border" style={{ paddingBottom: "var(--m-safe-b)" }} aria-label={t("playerControls.primary")}>
      <ul className="flex" style={{ height: "var(--m-nav-h)" }}>
        {mobilePrimaryNavItems.map(({ to, label, icon: Icon, destination }) => (
          <li key={to} className="min-w-0 flex-1">
            <Link to={to} aria-current={activeDestination === destination ? (location.pathname === to ? "page" : "location") : undefined} className={cn("h-full w-full flex flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary", activeDestination === destination ? "text-primary" : "text-muted-foreground")}>
              <Icon aria-hidden="true" className={cn("h-5 w-5 shrink-0", activeDestination === destination && "scale-110")} /><span className="max-w-full break-words text-center leading-tight">{label === "Schedule" ? t("nav.schedule") : label === "Inbox" ? t("nav.inbox") : label === "Chat" ? t("playerControls.chat") : label === "Education" ? "Learn" : "XP / AP"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};
