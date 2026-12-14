import { Award, BookOpen, CalendarClock, Inbox, ArrowUpRight } from "lucide-react";
import { format } from "date-fns";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import type { ActivityFeedRow, SkillProgressRow } from "@/hooks/useGameData";
import { useUnifiedInbox } from "@/hooks/useUnifiedInbox";
import { formatEducationSkillName } from "@/features/education/utils/educationUi";
import { formatFestivalInstant } from "@/features/festivals/appearances/bandFestivalAppearances";
import { MobileSectionCard } from "../components/MobilePrimitives";
import { closestBriefingSkill, latestBriefingOutcome, nextBriefingActivity } from "./dailyBriefing";
import type { useMobileDaySchedule } from "../hooks/useMobileDaySchedule";

type DaySchedule = ReturnType<typeof useMobileDaySchedule>;

function BriefingTile({ icon, heading, value, detail, onClick }: {
  icon: ReactNode;
  heading: string;
  value: string;
  detail: string;
  onClick: () => void;
}) {
  return <button type="button" onClick={onClick}
    className="group flex min-h-28 flex-col items-start gap-1 rounded-xl border bg-muted/20 p-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    aria-label={`${heading}: ${value}. ${detail}`}>
    <div className="flex w-full items-center justify-between gap-2 text-muted-foreground">
      <span className="flex items-center gap-1.5 text-xs font-semibold">{icon}{heading}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:text-primary" />
    </div>
    <p className="line-clamp-2 break-words text-sm font-bold leading-snug">{value}</p>
    <p className="line-clamp-2 text-xs text-muted-foreground">{detail}</p>
  </button>;
}

export function MobileDailyBriefing({ today, skills, activities, gameDataLoading, now, onShowToday }: {
  today: DaySchedule;
  skills: SkillProgressRow[];
  activities: ActivityFeedRow[];
  gameDataLoading: boolean;
  now: Date;
  onShowToday: () => void;
}) {
  const navigate = useNavigate();
  const inbox = useUnifiedInbox();
  const next = nextBriefingActivity(today.data, now);
  const closest = closestBriefingSkill(skills);
  const latest = latestBriefingOutcome(activities);
  const refreshingSnapshot = today.isFetching && today.hasSnapshot;
  const scheduleUncertain = today.offline || today.isError || refreshingSnapshot || !today.coreScheduleAvailable || today.warnings.length > 0;
  const nextStart = next ? new Date(next.scheduled_start) : null;
  const inProgress = next && nextStart && nextStart <= now;
  const nextTime = next ? (next.activity_type === "festival_performance"
    ? formatFestivalInstant(next.scheduled_start, next.metadata?.festival_timezone ?? null)
    : nextStart!.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) : null;
  const unreadValue = inbox.isLoading ? "Checking inbox…" : inbox.error ? "Inbox unavailable" :
    `${inbox.unreadCount} unread ${inbox.unreadCount === 1 ? "update" : "updates"}`;
  const inboxDetail = inbox.isLoading ? "Loading your updates" : inbox.error ? "Try opening inbox to refresh" :
    inbox.partialError ? "Some inbox sources could not refresh" :
    inbox.unreadCount ? "See your messages and alerts" : "All caught up";

  return <MobileSectionCard title="Today at a glance" subtitle={`${format(now, "EEEE, d MMMM")} · Read-only summary for your current character`}>
    <div className="grid grid-cols-2 gap-2" aria-label="Daily briefing">
      <BriefingTile icon={<CalendarClock className="h-4 w-4" />} heading="Next up"
        value={today.isLoading ? "Checking schedule…" : next ? next.title : scheduleUncertain ? "Schedule needs a refresh" : "Nothing else planned"}
        detail={today.isLoading ? "Today's activities" : next ? `${inProgress ? "Happening now" : nextTime}${today.offline || today.isError || refreshingSnapshot ? " · Last loaded" : scheduleUncertain ? " · Partial schedule" : ""}` : scheduleUncertain ? "Some activities may be missing" : "Your day is clear for now"}
        onClick={onShowToday} />
      <BriefingTile icon={<Inbox className="h-4 w-4" />} heading="Inbox" value={unreadValue}
        detail={inboxDetail} onClick={() => navigate("/mobile/inbox")} />
      <BriefingTile icon={<BookOpen className="h-4 w-4" />} heading="Learning"
        value={gameDataLoading ? "Checking skills…" : closest ? formatEducationSkillName(closest.slug) : "Explore your skills"}
        detail={gameDataLoading ? "Current progress" : closest ? `Level ${closest.current_level} · ${Math.round(closest.progress_percent)}% to next` : "View learning progress"}
        onClick={() => navigate("/mobile/education?tab=overview")} />
      <BriefingTile icon={<Award className="h-4 w-4" />} heading="Latest outcome"
        value={gameDataLoading ? "Checking results…" : latest ? latest.message || latest.activity_type.replace(/_/g, " ") : "No recent results"}
        detail={gameDataLoading ? "Your recent activity" : latest?.created_at ? new Date(latest.created_at).toLocaleDateString([], { day: "numeric", month: "short" }) : "See completed activities"}
        onClick={() => navigate("/mobile/results")} />
    </div>
  </MobileSectionCard>;
}
