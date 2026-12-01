import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, X, CalendarDays, CalendarPlus, Inbox, MessageSquare, Share2, Sparkles, GraduationCap, Music2, Award, MessageCircleHeart, Bell, Guitar, Users, CalendarClock, Disc3 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

const companionActions = [
  { key: "schedule", label: "My Schedule", icon: <CalendarDays className="h-5 w-5" />, to: "/mobile?view=day" },
  { key: "book", label: "Book Activity", icon: <CalendarPlus className="h-5 w-5" />, to: "/mobile?view=book" },
  { key: "inbox", label: "Inbox", icon: <Inbox className="h-5 w-5" />, to: "/mobile/inbox" },
  { key: "chat", label: "Game Chat", icon: <MessageSquare className="h-5 w-5" />, to: "/mobile/chat" },
  { key: "social", label: "Social Check-in", icon: <Users className="h-5 w-5" />, to: "/mobile/social-checkin" },
  { key: "progression", label: "Spend XP / AP", icon: <Sparkles className="h-5 w-5" />, to: "/mobile/progression" },
  { key: "education", label: "Education", icon: <GraduationCap className="h-5 w-5" />, to: "/mobile/education" },
  { key: "festivals", label: "Festivals", icon: <Music2 className="h-5 w-5" />, to: "/mobile/festivals" },
  { key: "results", label: "Recent Results", icon: <Award className="h-5 w-5" />, to: "/mobile/results" },
  { key: "band", label: "Band & Gigs", icon: <Guitar className="h-5 w-5" />, to: "/mobile/band" },
  { key: "gigDay", label: "Gig Day", icon: <CalendarClock className="h-5 w-5" />, to: "/mobile/gig-day" },
  { key: "musicProgress", label: "Music Progress", icon: <Disc3 className="h-5 w-5" />, to: "/mobile/music-progress" },
  { key: "feedback", label: "Feedback", icon: <MessageCircleHeart className="h-5 w-5" />, to: "/mobile/feedback" },
  { key: "share", label: "Share", icon: <Share2 className="h-5 w-5" />, to: "/mobile/share" },
  { key: "alerts", label: "Notifications", icon: <Bell className="h-5 w-5" />, to: "/mobile/alerts" },
];

export const FabMenu = () => {
  const { t } = useTranslation();
  const labels: Record<string, string> = { schedule: t("playerControls.mySchedule"), book: t("playerControls.bookActivity"), inbox: t("nav.inbox"), chat: t("playerControls.gameChat"), social: "Social Check-in", progression: t("playerControls.spendPoints"), education: "Education", festivals: "Festivals", results: "Recent Results", band: "Band & Gigs", gigDay: "Gig Day", musicProgress: "Music Progress", feedback: "Feedback", share: t("common.share"), alerts: "Notifications" };
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return <>
    <Button variant="ghost" onClick={() => setOpen((value) => !value)} aria-label={t(open ? "playerControls.closeActions" : "playerControls.openActions")} className={cn("fixed z-40 right-4 rounded-full h-14 w-14 flex items-center justify-center shadow-lg","bg-primary text-primary-foreground active:scale-95 transition-transform")} style={{ bottom: "calc(var(--m-nav-h) + var(--m-safe-b) + 12px)" }}>
      {open ? <X className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
    </Button>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" aria-describedby={undefined} className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pb-8">
        <SheetHeader className="text-left mb-3"><SheetTitle>{t("playerControls.quickActions")}</SheetTitle></SheetHeader>
        <div className="grid grid-cols-2 gap-3">
          {companionActions.map((action) => <Button variant="ghost" key={action.key} onClick={() => { setOpen(false); navigate(action.to); }} className="rm-mcard rm-tap h-auto whitespace-normal flex flex-col items-center justify-center gap-1.5 py-3 active:scale-95"><div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">{action.icon}</div><div className="text-[11px] font-medium text-center leading-tight">{labels[action.key]}</div></Button>)}
        </div>
      </SheetContent>
    </Sheet>
  </>;
};
