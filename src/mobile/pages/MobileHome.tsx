import { uiV2Class } from "@/config/uiV2";
import { ArtworkImage, CharacterPortrait } from "@/components/game-art/GameArtwork";
import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { HeartPulse, Battery, Trophy, MapPin, Wallet, BarChart3, Headphones } from "lucide-react";
import { formatCompanionMoney } from "../money/mobileMoney";
import { useState, type ReactNode } from "react";
import { addDays, format, startOfDay } from "date-fns";
import { AlertTriangle, CalendarDays, CalendarPlus, Clock3, Sparkles, Award, Guitar, Users, CalendarClock, Disc3, Share2, GraduationCap, Bell } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { scheduleStatusLabel, filterScheduleActivities, type ScheduleViewFilter } from "@/lib/schedulePresentation";
import { Button } from "@/components/ui/button";
import { useGameData } from "@/hooks/useGameData";
import { DailyStipendCard } from "@/components/attributes/DailyStipendCard";
import { useCashAccount } from "@/hooks/useFinancialHistory";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { MobileBook } from "../components/MobileBook";
import { MobileWellnessOverview, recordedVital } from "../components/MobileWellnessOverview";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileEntityCard, MobileErrorState, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { useMobileDaySchedule } from "@/mobile/hooks/useMobileDaySchedule";
import { useMobileVisibleClock } from "../hooks/useMobileForeground";
import { MobileDailyBriefing } from "../briefing/MobileDailyBriefing";
import { FESTIVAL_APPEARANCE_HIGHLIGHT, formatFestivalInstant } from "@/features/festivals/appearances/bandFestivalAppearances";

const formatTime = (value: string) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
type MobileDayQuery = ReturnType<typeof useMobileDaySchedule>;

function CompanionShortcut({ title, description, icon, onClick }: {
  title: string; description: string; icon: ReactNode; onClick: () => void;
}) {
  return <button type="button" onClick={onClick} aria-label={title}
    className="flex min-h-20 min-w-0 flex-col items-start gap-1 rounded-xl border bg-muted/20 p-2.5 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
    <span className="text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{title}</span>
    <span className="text-xs leading-snug text-muted-foreground">{description}</span>
  </button>;
}

function ScheduleWarnings({ schedule }: { schedule: MobileDayQuery }) {
  if (!schedule.warnings.length) return null;
  return <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><div className="min-w-0 flex-1"><div className="font-semibold">Schedule may be incomplete</div><div className="mt-1 text-xs text-muted-foreground">Could not refresh: {schedule.warnings.join(", ")}.</div><button className="mt-2 text-xs font-semibold text-primary" onClick={() => schedule.refetch()}>Retry schedule</button></div></div></div>;
}

function ScheduleList({ schedule, isToday, now, filter }: { schedule: MobileDayQuery; isToday: boolean; now: number; filter: ScheduleViewFilter }) {
  const uncertain = schedule.offline || schedule.isError || schedule.warnings.length > 0 || (schedule.isFetching && schedule.hasSnapshot);
  if (schedule.offline && !schedule.hasSnapshot) return <EmptyState title="Schedule unavailable offline" message="Reconnect to load this day. Do not assume it is free." />;
  if (schedule.isLoading) return <SkeletonCard />;
  if (schedule.isError && !schedule.hasSnapshot) return <MobileErrorState message="Your schedule could not be loaded." onRetry={() => schedule.refetch()} />;
  if (!schedule.data.length && uncertain) return <EmptyState title="Schedule not verified" message="No saved activities for this day. Reconnect and refresh before assuming it is free." />;
  if (!schedule.data.length) return schedule.coreScheduleAvailable ? <EmptyState title="Open day" message={isToday ? "You have no scheduled activities for today." : "No activities are scheduled for this day."} /> : <EmptyState title="Schedule unavailable" message="Retry before assuming the day is free." />;
  const visible = filterScheduleActivities(schedule.data, filter, now);
  if (!visible.length) return <EmptyState title="No matching activities" message="Choose another filter or day. This does not mean the day is free." />;
  return <div className="space-y-2">{visible.map((activity) => {
    const festival = activity.activity_type === "festival_performance";
    const clock = festival ? `${formatFestivalInstant(activity.scheduled_start, activity.metadata?.festival_timezone ?? null)}–${formatFestivalInstant(activity.scheduled_end, activity.metadata?.festival_timezone ?? null)}` : `${formatTime(activity.scheduled_start)}–${formatTime(activity.scheduled_end)}`;
    return <MobileEntityCard key={`${activity.activity_type}-${activity.id}`} className={festival ? `rm-mcard--festival ${FESTIVAL_APPEARANCE_HIGHLIGHT}` : undefined} title={activity.title} subtitle={`${activity.metadata?.date_only ? "Set time TBA" : clock}${activity.location ? ` • ${activity.location}` : ""}`} icon={festival ? <Sparkles className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />} meta={<MobileStatusBadge tone={activity.status === "completed" ? "success" : activity.status === "in_progress" && Date.parse(activity.scheduled_end) > now ? "info" : "neutral"}>{scheduleStatusLabel(activity, now)}</MobileStatusBadge>} />;
  })}</div>;
}

export default function MobileHome() {
  const navigate = useNavigate();
  const { userId, profileId } = useActiveProfile();
  const [params, setParams] = useSearchParams();
  const [dayOffset, setDayOffset] = useState(0);
  const [filter, setFilter] = useState<ScheduleViewFilter>("all");
  const now = useMobileVisibleClock(60_000);
  const todayStart = startOfDay(now);
  const chosenDate = addDays(todayStart, dayOffset);
  // The briefing always shows today. When browsing another day, load just that
  // selected day alongside today, never all seven expensive schedule sources.
  const todaySchedule = useMobileDaySchedule(todayStart, userId, profileId);
  const otherDaySchedule = useMobileDaySchedule(chosenDate,
    dayOffset === 0 ? null : userId, dayOffset === 0 ? null : profileId);
  const schedule = dayOffset === 0 ? todaySchedule : otherDaySchedule;
  const days = Array.from({ length: 7 }, (_, offset) => addDays(todayStart, offset));
  const { profile, xpWallet, dailyXpGrant, skillProgress, activities, currentCity, loading, refetch } = useGameData();
  // GameData refreshes asynchronously after character switches. Never render
  // the previous character's outcomes or skill progress in a new briefing.
  const hasActiveGameData = !!profileId && profile?.id === profileId;
  const mode = params.get("view") === "book" ? "book" : "schedule";
  const recoveryOnly = params.get("activity") === "recovery";
  const cashAccount = useCashAccount(mode === "schedule");
  const cashValue = cashAccount.isProfileLoading || cashAccount.isLoading ? "Loading…"
    : !profileId || cashAccount.isError || !cashAccount.data?.default_currency_code ? "Unavailable"
    : formatCompanionMoney(cashAccount.data.availableBalance, cashAccount.data.default_currency_code);
  const showTodaySchedule = () => {
    setDayOffset(0);
    setFilter("all");
    navigate("/mobile#mobile-week-schedule", { replace: true });
  };
  if (mode === "book") return <MobileBook key={`${profileId ?? "no-character"}:${recoveryOnly}`} profileId={profileId} recoveryOnly={recoveryOnly} onBack={() => setParams({}, { replace: true })} />;

  return <div className="space-y-4">
    {uiV2Class ? <section className="rm-game-panel relative isolate overflow-hidden rounded-lg border bg-card p-3 text-white"><ArtworkImage scene="backstage" className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="480px" /><span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/85 to-black/60" /><div className="flex items-center gap-3">{hasActiveGameData && <CharacterPortrait id={profileId ?? undefined} name={profile?.display_name || profile?.username} src={profile?.avatar_url} className="h-14 w-14 shrink-0 rounded-md border border-white/30" />}<div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-amber-200">Companion / Schedule</p><h1 className="text-xl font-bold">Today</h1><p className="text-xs text-slate-200">{format(todayStart,"EEEE, d MMMM")}</p>{hasActiveGameData && <p className="text-sm font-medium [overflow-wrap:anywhere]">{profile?.display_name || profile?.username}</p>}</div></div></section> : <MobileSectionHeader eyebrow="Mobile Companion" title="Today" description={format(todayStart, "EEEE, d MMMM")} />}
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" className="min-h-14 h-auto whitespace-normal justify-start gap-2 px-2" onClick={showTodaySchedule}><CalendarDays className="h-5 w-5" />My Schedule</Button>
      <Button className="min-h-14 justify-start gap-2" onClick={() => setParams({ view: "book" })}><CalendarPlus className="h-5 w-5" />Book Activity</Button>
    </div>
    <MobileDailyBriefing today={todaySchedule} now={now}
      skills={hasActiveGameData ? skillProgress : []}
      activities={hasActiveGameData ? activities : []}
      gameDataLoading={loading || !hasActiveGameData}
      onShowToday={showTodaySchedule} />
    <section aria-label="Character snapshot" className="space-y-2">
      <h2 className="text-sm font-semibold">Your snapshot</h2>
      <p className="text-xs text-muted-foreground">Last loaded character data. Tap a panel for details.</p>
      <div className="grid grid-cols-2 gap-2">
        <OverviewPanel title="Health" icon={HeartPulse} value={loading || !hasActiveGameData ? "Loading…" : recordedVital(profile?.health) === null ? "Unavailable" : `${profile?.health}/100`} to="/mobile/health" />
        <OverviewPanel title="Energy" icon={Battery} value={loading || !hasActiveGameData ? "Loading…" : recordedVital(profile?.energy) === null ? "Unavailable" : `${profile?.energy}/100`} to="/mobile/health" />
        <OverviewPanel title="Skill XP" icon={GraduationCap} value={loading || !hasActiveGameData ? "Loading…" : (uiV2Class && xpWallet?.profile_id !== profileId) || xpWallet?.skill_xp_balance == null ? "Unavailable" : xpWallet.skill_xp_balance.toLocaleString()} to="/mobile/progression" />
        {uiV2Class && <OverviewPanel title="Attribute points" icon={Sparkles} value={loading || !hasActiveGameData ? "Loading…" : xpWallet?.profile_id !== profileId || xpWallet?.attribute_points_balance == null ? "Unavailable" : xpWallet.attribute_points_balance.toLocaleString()} to="/mobile/progression" />}
        <OverviewPanel title="Career level" icon={Trophy} value={loading || !hasActiveGameData ? "Loading…" : profile?.level == null ? "Unavailable" : `${profile.level}/100`} to="/mobile/progression" />
        <OverviewPanel title="Cash" icon={Wallet} value={cashValue} description="Available to spend" to="/mobile/money" />
        <OverviewPanel title="Chart positions" icon={BarChart3} description="Your band's songs in the latest charts" to="/mobile/charts" />
        <OverviewPanel title="Songs" icon={Headphones} description="Listen to recordings and write" to="/mobile/songs" />
        <OverviewPanel title="Travel & city" icon={MapPin} description={hasActiveGameData && !loading && currentCity ? currentCity.name : "Location and trips"} to="/mobile/travel" />
      </div>
      {hasActiveGameData && !loading && currentCity && <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-4 w-4" aria-hidden />{currentCity.name}</p>}
    </section>
    {hasActiveGameData && xpWallet ? <DailyStipendCard lastClaimDate={xpWallet.last_stipend_claim_date ?? dailyXpGrant?.created_at} streak={xpWallet.stipend_claim_streak ?? 0} lifetimeSxp={xpWallet.skill_xp_lifetime ?? xpWallet.lifetime_xp ?? 0} onClaimed={async () => { await refetch(); }} /> : null}
    <div id="mobile-week-schedule" className="scroll-mt-2"><MobileSectionCard title="Upcoming week" subtitle="Your character's gigs, travel, learning and other activities." action={<Button size="sm" onClick={() => setParams({ view: "book" })}>Book</Button>}>
      <div className="space-y-3">
        <div className={uiV2Class ? "grid grid-cols-[repeat(7,minmax(44px,1fr))] gap-1 overflow-x-auto pb-1" : "grid grid-cols-7 gap-1"} role="group" aria-label="Choose schedule day">
          {days.map((day, offset) => <button type="button" key={format(day, "yyyy-MM-dd")}
            className={`flex min-w-0 min-h-12 flex-col items-center justify-center rounded-lg border text-xs ${dayOffset === offset ? "border-primary bg-primary/10 font-bold text-primary" : "border-border text-muted-foreground"}`}
            aria-pressed={dayOffset === offset}
            aria-label={`${offset === 0 ? "Today" : format(day, "EEEE")}, ${format(day, "d MMMM")}`}
            onClick={() => setDayOffset(offset)}>
            <span>{offset === 0 ? "Today" : format(day, "EEE")}</span>
            <span className="text-base">{format(day, "d")}</span>
          </button>)}
        </div>
        <p className="text-sm font-semibold">{dayOffset === 0 ? "Today" : format(chosenDate, "EEEE, d MMMM")}</p>
        {(schedule.offline || schedule.isError || schedule.isFetching) && schedule.hasSnapshot && <p role="status" className="rounded-xl border border-amber-500/30 p-3 text-xs text-muted-foreground">Showing last loaded schedule{schedule.dataUpdatedAt ? ` (${new Date(schedule.dataUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})` : ""}. It may be outdated.</p>}
        <ScheduleWarnings schedule={schedule} />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter activities">{(["all", "upcoming", "current", "history"] as const).map(value => <Button key={value} size="sm" className="min-h-11 capitalize" variant={filter === value ? "default" : "outline"} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</Button>)}</div>
        <ScheduleList schedule={schedule} isToday={dayOffset === 0} now={now.getTime()} filter={filter} />
      </div>
    </MobileSectionCard></div>
    <div id="mobile-wellness" className="scroll-mt-2"><MobileWellnessOverview profile={profile} profileId={profileId} loading={loading} onRecovery={() => setParams({ view: "book", activity: "recovery" })} /></div>
    <MobileSectionCard title="Learning & alerts" subtitle="Keep learning and choose your reminders."><div className="grid grid-cols-2 gap-2"><CompanionShortcut title="Education" description="Courses and skills" icon={<GraduationCap className="h-5 w-5" />} onClick={() => navigate("/mobile/education")} /><CompanionShortcut title="Notifications" description="Manage activity reminders" icon={<Bell className="h-5 w-5" />} onClick={() => navigate("/mobile/alerts")} /></div></MobileSectionCard>
    <details className="rounded-xl border border-border/60 bg-card p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-semibold">Explore more companion features</summary><div className="space-y-3">
    <MobileSectionCard title="Music & career" subtitle="Quick check-ins for shows, songs and milestones. Manage your career on desktop.">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Music companion shortcuts">
        <CompanionShortcut title="Gig day" description="Next show countdown and setlist" icon={<CalendarClock className="h-5 w-5" />} onClick={() => navigate("/mobile/gig-day")} />
        <CompanionShortcut title="Music progress" description="Writing, recordings and releases" icon={<Disc3 className="h-5 w-5" />} onClick={() => navigate("/mobile/music-progress")} />
        <CompanionShortcut title="Band & gigs" description="Upcoming shows and band progress" icon={<Guitar className="h-5 w-5" />} onClick={() => navigate("/mobile/band")} />
        <CompanionShortcut title="Recent results & rewards" description="Activity outcomes and progress" icon={<Award className="h-5 w-5" />} onClick={() => navigate("/mobile/results")} />
      </div>
    </MobileSectionCard>
    <MobileSectionCard title="Connect & share" subtitle="Stay in touch and celebrate milestones on the go.">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Social companion shortcuts">
        <CompanionShortcut title="Social check-in" description="Friends, requests and conversations" icon={<Users className="h-5 w-5" />} onClick={() => navigate("/mobile/social-checkin")} />
        <CompanionShortcut title="Share" description="Share your RockMundo progress" icon={<Share2 className="h-5 w-5" />} onClick={() => navigate("/mobile/share")} />
      </div>
    </MobileSectionCard>
    </div></details>
  </div>;
}
