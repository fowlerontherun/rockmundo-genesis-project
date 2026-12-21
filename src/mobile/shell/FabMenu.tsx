import { uiV2Class } from "@/config/uiV2";
import { useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, CalendarDays, CalendarPlus, Inbox, MessageSquare, Share2, Sparkles, GraduationCap, Music2, Award, MessageCircleHeart, Bell, Guitar, Users, CalendarClock, Disc3, Wallet, BarChart3, Headphones, HeartPulse, MapPin } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

type ActionGroup = "daily" | "music" | "social" | "more";
const groups: { key: ActionGroup; titleKey: string }[] = [
  { key: "daily", titleKey: "playerControls.dailyEssentials" },
  { key: "music", titleKey: "playerControls.musicCareer" },
  { key: "social", titleKey: "playerControls.connectShare" },
  { key: "more", titleKey: "playerControls.moreActions" },
];

const companionActions = [
  { key: "schedule", group: "daily", icon: <CalendarDays className="h-5 w-5" />, to: "/mobile#mobile-week-schedule" },
  { key: "book", group: "daily", icon: <CalendarPlus className="h-5 w-5" />, to: "/mobile?view=book" },
  { key: "inbox", group: "daily", icon: <Inbox className="h-5 w-5" />, to: "/mobile/inbox" },
  { key: "alerts", group: "daily", icon: <Bell className="h-5 w-5" />, to: "/mobile/alerts" },
  { key: "health", group: "daily", icon: <HeartPulse className="h-5 w-5" />, to: "/mobile/health" },
  { key: "travel", group: "daily", icon: <MapPin className="h-5 w-5" />, to: "/mobile/travel" },
  { key: "money", group: "daily", icon: <Wallet className="h-5 w-5" />, to: "/mobile/money" },
  { key: "gigDay", group: "music", icon: <CalendarClock className="h-5 w-5" />, to: "/mobile/gig-day" },
  { key: "band", group: "music", icon: <Guitar className="h-5 w-5" />, to: "/mobile/band" },
  { key: "musicProgress", group: "music", icon: <Disc3 className="h-5 w-5" />, to: "/mobile/music-progress" },
  { key: "songs", group: "music", icon: <Headphones className="h-5 w-5" />, to: "/mobile/songs" },
  { key: "charts", group: "music", icon: <BarChart3 className="h-5 w-5" />, to: "/mobile/charts" },
  { key: "festivals", group: "music", icon: <Music2 className="h-5 w-5" />, to: "/mobile/festivals" },
  { key: "results", group: "music", icon: <Award className="h-5 w-5" />, to: "/mobile/results" },
  { key: "progression", group: "music", icon: <Sparkles className="h-5 w-5" />, to: "/mobile/progression" },
  { key: "education", group: "music", icon: <GraduationCap className="h-5 w-5" />, to: "/mobile/education" },
  { key: "chat", group: "social", icon: <MessageSquare className="h-5 w-5" />, to: "/mobile/chat" },
  { key: "social", group: "social", icon: <Users className="h-5 w-5" />, to: "/mobile/social-checkin" },
  { key: "share", group: "social", icon: <Share2 className="h-5 w-5" />, to: "/mobile/share" },
  { key: "feedback", group: "more", icon: <MessageCircleHeart className="h-5 w-5" />, to: "/mobile/feedback" },
] as const satisfies ReadonlyArray<{ key: string; group: ActionGroup; icon: ReactNode; to: string }>;

export const FabMenu = ({ active = false }: { active?: boolean }) => {
  const { t } = useTranslation();
  const labels: Record<string, string> = { schedule: t("playerControls.mySchedule"), book: t("playerControls.bookActivity"), inbox: t("nav.inbox"), chat: t("playerControls.gameChat"), social: "Social Check-in", progression: t("playerControls.spendPoints"), education: "Education", festivals: "Festivals", results: "Recent Results", band: "Band & Gigs", gigDay: "Gig Day", musicProgress: "Music Progress", feedback: "Feedback", share: t("common.share"), alerts: "Notifications", money: "Money", charts: "Chart Positions", songs: "Songs: Listen & Write", health: "Health & Energy", travel: "Travel & City" };
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const terms = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const filtered = companionActions.filter((action) => {
    const group = groups.find((item) => item.key === action.group);
    const text = `${labels[action.key]} ${action.key} ${action.to} ${group ? t(group.titleKey) : ""}`.toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  });
  return <Sheet open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSearch(""); }}>
    <SheetTrigger asChild><button type="button" aria-label={`More: ${t("playerControls.openActions")}`} aria-current={active ? "location" : undefined} className={cn("h-full w-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary", active ? "text-primary" : "text-muted-foreground")}><span className={cn("flex h-8 w-full max-w-12 items-center justify-center rounded-xl", active && "bg-primary/15")}><Menu className="h-5 w-5" aria-hidden /></span><span>More</span></button></SheetTrigger>
      <SheetContent side="bottom" onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }} className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] [&>button:last-child]:min-h-11 [&>button:last-child]:min-w-11">
        <SheetHeader className="text-left mb-3 pr-12"><SheetTitle ref={titleRef} tabIndex={-1}>{t("playerControls.quickActions")}</SheetTitle></SheetHeader>
        <SheetDescription className="mb-3 text-xs text-muted-foreground">{t("playerControls.companionHint")}</SheetDescription>
        <label htmlFor="mobile-companion-search" className="mb-1 block text-xs font-semibold">{t("playerControls.findAction")}</label>
        <Input id="mobile-companion-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("playerControls.findActionPlaceholder")} className="mb-4 min-h-11" />
        {uiV2Class ? <Button asChild variant="outline" className="mb-3 min-h-11 w-full whitespace-normal"><a href="/home?mobile=0&desktop=off">{t("playerControls.fullGame")}</a></Button> : <p className="mb-4 text-xs text-muted-foreground">RockMundo Mobile Companion — full career management is available on desktop at <a href="https://rockmundo.uk" className="font-semibold text-primary underline">rockmundo.uk</a>.</p>}
        <div className="space-y-4" aria-label={t("playerControls.quickActions")}>
          {groups.map((group) => {
            const actions = filtered.filter((action) => action.group === group.key);
            if (!actions.length) return null;
            return <section key={group.key} aria-labelledby={`companion-group-${group.key}`} className="space-y-2">
              <h3 id={`companion-group-${group.key}`} className="text-sm font-semibold">{t(group.titleKey)}</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {actions.map((action) => <Button variant="ghost" key={action.key} onClick={() => { setOpen(false); setSearch(""); navigate(action.to); }} className="rm-mcard rm-tap h-auto min-h-14 whitespace-normal flex items-center justify-start gap-2 px-2 py-2 motion-safe:active:scale-95"><div className="h-8 w-8 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center">{action.icon}</div><div className="text-xs font-medium text-left leading-tight break-words min-w-0 max-w-full">{labels[action.key]}</div></Button>)}
              </div>
            </section>;
          })}
          {!filtered.length && <p role="status" className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">{t("playerControls.noMatchingActions").replace("{query}", search)}</p>}
        </div>
      </SheetContent>
  </Sheet>;
};
