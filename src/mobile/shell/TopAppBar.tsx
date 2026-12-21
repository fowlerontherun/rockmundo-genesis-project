import { uiV2Class } from "@/config/uiV2";
import { MobilePlayerHud } from "@/components/fm/PlayerHud";
import { CareerLevelIndicator } from "@/features/progression/CareerLevelIndicator";
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Bell, Inbox as InboxIcon, LogOut, Menu, Monitor } from "lucide-react";
import { CharacterSwitcher } from "@/components/character/CharacterSwitcher";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { FestiveToggle } from "@/features/seasonal/FestiveToggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth-context";
import { useTranslation } from "@/hooks/useTranslation";
import { useUnifiedInboxUnreadCount } from "@/hooks/useUnifiedInbox";

const titleFor = (pathname: string, search: string, t: (key: string) => string) => {
  pathname = pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/mobile") {
    const view = new URLSearchParams(search).get("view");
    if (view === "book") return new URLSearchParams(search).get("activity") === "recovery" ? t("playerControls.recoveryTitle") : t("playerControls.bookActivity");
    return t("nav.schedule");
  }
  if (pathname === "/mobile/inbox") return t("nav.inbox");
  if (pathname === "/mobile/chat") return t("playerControls.gameChat");
  if (pathname.startsWith("/mobile/conversation/")) return "Direct messages";
  if (pathname === "/mobile/results") return "Recent results";
  if (pathname === "/mobile/band") return t("playerControls.bandTitle");
  if (pathname === "/mobile/gig-day") return t("playerControls.gigDayTitle");
  if (pathname === "/mobile/music-progress") return t("playerControls.musicProgressTitle");
  if (pathname === "/mobile/social-checkin") return t("playerControls.socialCheckinTitle");
  if (pathname === "/mobile/feedback") return "Feedback";
  if (pathname === "/mobile/share") return "Share RockMundo";
  if (pathname === "/mobile/alerts") return "Notifications";
  if (pathname === "/mobile/progression") return t("playerControls.progression");
  if (pathname === "/mobile/education") return "Education";
  if (pathname === "/mobile/festivals") return "Festivals";
  if (pathname.startsWith("/mobile/festivals/")) return "Festival guide";
  if (pathname.startsWith("/mobile/university/")) return "University";
  return "RockMundo Mobile";
};

export const TopAppBar = () => {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const unreadCount = useUnifiedInboxUnreadCount();
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      navigate("/auth", { replace: true });
    } catch (error) {
      console.error("Could not sign out of mobile companion:", error);
      setSigningOut(false);
    }
  };

  return (
    <header className="rm-mobile-header sticky top-0 z-30 shrink-0 border-b border-border bg-background/95 backdrop-blur" style={{ paddingTop: "var(--m-safe-t)" }}>
      <div className="flex min-w-0 items-center gap-1.5 px-2 sm:px-3" style={{ height: "var(--m-appbar-h)" }}>
        <CharacterSwitcher mobile />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] uppercase leading-none tracking-wider text-muted-foreground">RockMundo · Companion</div>
          <div className="truncate text-[16px] font-semibold leading-tight">{titleFor(location.pathname, location.search, t)}</div>
        </div>
        <CareerLevelIndicator />
        <Button variant="ghost" size="icon" onClick={() => navigate("/mobile/inbox")} className="rm-tap relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-muted" aria-label={`${t("nav.inbox")}${unreadCount ? `, ${unreadCount} ${t("playerControls.unread")}` : ""}`}>
          <InboxIcon className="h-5 w-5" />
          {unreadCount > 0 && <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unreadCount > 9 ? "9+" : unreadCount}</span>}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" disabled={signingOut} aria-label="Account menu" className="rm-tap h-10 w-10 shrink-0">
              <Menu className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-16px)]">
            <DropdownMenuLabel>RockMundo Mobile Companion</DropdownMenuLabel>
            <div className="flex min-h-11 items-center justify-between px-2"><span>Language</span><LanguageSwitcher /></div>
            <div className="flex min-h-11 items-center justify-between px-2"><span>Seasonal theme</span><FestiveToggle className="h-9 w-9" /></div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/mobile/alerts")} className="min-h-11 cursor-pointer">
              <Bell className="mr-2 h-4 w-4" />Notifications
            </DropdownMenuItem>
            {uiV2Class && <DropdownMenuItem asChild className="min-h-11 cursor-pointer"><a href="/home?mobile=0&desktop=off"><Monitor className="mr-2 h-4 w-4" />{t("playerControls.fullGame")}</a></DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={signingOut} onSelect={() => void handleLogout()} className="min-h-11 cursor-pointer">
              <LogOut className="mr-2 h-4 w-4" />{signingOut ? "Signing out..." : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {uiV2Class && <MobilePlayerHud />}
    </header>
  );
};
