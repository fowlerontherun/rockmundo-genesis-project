import { uiV2Class } from "@/config/uiV2";
import { DashboardToday } from "@/components/dashboard/DashboardToday";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { fetchFinanceCommandCenter } from "@/lib/api/financeCommandCenter";
import { formatMoney, fromMinorUnits } from "@/lib/financeFormatting";
import { PersonalisedOverview } from "@/components/dashboard/PersonalisedOverview";
import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { Heart, Wallet, Users, Mic2, Globe, MessageSquare } from "lucide-react";
import { WeeklyCommunityGoal } from "@/features/weekly-song-spotlight/WeeklyCommunityGoal";
import { ActivityScene } from "@/components/dashboard/ActivityScene";
import { fetchUnreadCharacterNotifications } from "@/lib/unreadNotifications";
import { useMemo, useRef, useState } from "react";
import { DetailDrawer, DetailMetricList } from "@/components/hub/DetailDrawer";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { panelValue, useDashboardSectionData } from "@/hooks/useSectionPanelData";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth-context";
import { useGameData } from "@/hooks/useGameData";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow, addDays, startOfWeek, format as formatDate } from "date-fns";
import { User, Trophy, Calendar, ChevronLeft, ChevronRight, CalendarDays, Star, Flame, BarChart3, Activity as ActivityIcon, Sparkles, Bell, Target, UserPlus, Share2, MessageSquareHeart, Music2 } from "lucide-react";
import { StandardPageLayout } from "@/components/ui/StandardPageLayout";
import { PageEmptyState, PageErrorState, PageLoadingState } from "@/components/ui/page-state";

import { DashboardQuickActions } from "@/components/dashboard/DashboardQuickActions";
import { DashboardHero, useDashboardHeroData } from "@/components/dashboard/DashboardHero";
import { RecentActivitySection } from "@/components/dashboard/RecentActivitySection";
import { DaySchedule } from "@/components/schedule/DaySchedule";
import { DebtWarningBanner } from "@/components/prison/DebtWarningBanner";
import { CharacterFameOverview } from "@/components/fame/CharacterFameOverview";
import { LocationHeader } from "@/components/location/LocationHeader";
import { GigLocationWarning } from "@/components/notifications/GigLocationWarning";
import { DashboardOverviewTabs } from "@/components/dashboard/DashboardOverviewTabs";
import { VipStatusCard } from "@/components/VipStatusCard";
import { VipTrialPrompt } from "@/components/dashboard/VipTrialPrompt";
import { CareerResumeCard } from "@/features/career-resume/CareerResumeCard";
import { BehaviorSettingsTab } from "@/components/dashboard/BehaviorSettingsTab";
import { CharacterIdentityCard } from "@/components/character";
import { ReputationCard } from "@/components/reputation";
import { usePlayerSurvey } from "@/hooks/usePlayerSurvey";
import { PlayerSurveyModal } from "@/components/survey/PlayerSurveyModal";
import { PlayerFeedbackPulseCard } from "@/features/player-feedback-pulse/PlayerFeedbackPulseCard";
import { SURVEY_REWARD } from "@/lib/playerSurvey";
import { CharacterUnreadWidget } from "@/components/dashboard/CharacterUnreadWidget";
import { TodaysBriefing } from "@/components/dashboard/TodaysBriefing";
import { ManagerRecommendationsPanel } from "@/components/dashboard/ManagerRecommendationsPanel";
import { GettingStartedPanel } from "@/components/dashboard/GettingStartedPanel";
import { ReferralWelcomeCard } from "@/components/dashboard/ReferralWelcomeCard";
import { HalloweenDashboardBanner } from "@/features/seasonal/HalloweenEventNotice";
import { WorldNewsList } from "@/components/world/WorldNewsList";

import { Link } from "react-router-dom";
import { generatePlayerGoals, type PlayerGoalInput } from "@/lib/playerGoals";
import { referralShareOnCooldown } from "@/lib/referralShare";
import { AvatarShareStudio } from "@/features/shareable-moments/CharacterShareStudio";
import type { CharacterProfileShareMoment } from "@/features/shareable-moments/characterProfile";

const StatusMetric = ({ label, value, icon: Icon }: { label: string; value: string | number; icon: typeof Bell }) => (
  <div className="rounded-lg border bg-card/50 p-3">
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Icon className="h-3.5 w-3.5 text-primary" />
      {label}
    </div>
    <p className="mt-1 text-lg font-semibold text-foreground">{value}</p>
  </div>
);



const GoalsProgressPanel = ({ profile, userId, compact }: { profile: any; userId?: string; compact?: boolean }) => {
  const profileId = profile?.id;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["dashboard-player-goals", profileId, userId],
    enabled: !!profileId && !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<PlayerGoalInput> => {
      const now = new Date();
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const nowIso = now.toISOString();
      const client: any = supabase;

      const [songsResult, membershipsResult, activitiesResult] = await Promise.all([
        client.from("songs").select("id, status").eq("profile_id", profileId).or("archived.is.null,archived.eq.false").limit(500),
        client.from("band_members").select("band_id").eq("profile_id", profileId).eq("member_status", "active"),
        client
          .from("player_scheduled_activities")
          .select("id, activity_type, scheduled_start, status")
          .eq("profile_id", profileId)
          .gte("scheduled_start", nowIso)
          .in("status", ["scheduled", "in_progress"])
          .limit(50),
      ]);

      if (songsResult.error) throw songsResult.error;
      if (membershipsResult.error) throw membershipsResult.error;
      if (activitiesResult.error) throw activitiesResult.error;

      const bandIds = (membershipsResult.data || []).map((membership: any) => membership.band_id).filter(Boolean);
      // A legacy account-owned release is not evidence that this character
      // released music. Use active band membership or a linked character song.
      const [bandReleaseResult, personalReleaseResult, rehearsalsResult] = await Promise.all([
        bandIds.length > 0
          ? client.from("releases").select("id").in("band_id", bandIds).eq("release_status", "released").limit(1)
          : { data: [], error: null },
        client.from("release_songs")
          .select("release_id, song:songs!inner(profile_id), release:releases!release_songs_release_id_fkey!inner(release_status,band_id)")
          .eq("song.profile_id", profileId)
          .eq("release.release_status", "released")
          .is("release.band_id", null)
          .limit(1),
        bandIds.length > 0
          ? client
              .from("band_rehearsals")
              .select("id, scheduled_start, status")
              .in("band_id", bandIds)
              .gte("scheduled_start", weekAgo)
              .limit(50)
          : { data: [], error: null },
      ]);

      if (bandReleaseResult.error) throw bandReleaseResult.error;
      if (personalReleaseResult.error) throw personalReleaseResult.error;
      if (rehearsalsResult.error) throw rehearsalsResult.error;

      const songs = songsResult.data || [];
      const activities = activitiesResult.data || [];
      const rehearsals = rehearsalsResult.data || [];

      return {
        draftSongs: songs.filter((song: any) => ["draft", "completed"].includes(song.status)).length,
        recordedSongs: songs.filter((song: any) => ["recorded", "released"].includes(song.status)).length,
        releasedMusic: Number(Boolean(bandReleaseResult.data?.length || personalReleaseResult.data?.length || songs.some((song: any) => song.status === "released"))),
        upcomingRehearsals: rehearsals.filter((rehearsal: any) => new Date(rehearsal.scheduled_start) >= now && rehearsal.status !== "cancelled").length,
        recentRehearsals: rehearsals.filter((rehearsal: any) => new Date(rehearsal.scheduled_start) < now && rehearsal.status === "completed").length,
        upcomingActivities: activities.length,
        health: profile?.health ?? 100,
        energy: profile?.energy ?? 100,
        fans: profile?.fans ?? profile?.fan_count ?? 0,
        fame: profile?.fame ?? 0,
      };
    },
  });

  const goals = data ? generatePlayerGoals(data) : [];

  if (compact) {
    if (error) return <button onClick={() => void refetch()}>Goals unavailable · Retry</button>;
    if (isLoading) return <>Loading…</>;
    if (!goals.length) return <Link to="/booking/songwriting">Start songwriting</Link>;
    return <>{goals.slice(0, 3).map(goal => <Link className="flex justify-between gap-2 hover:underline" key={goal.id} to={goal.href}>
      <span>{goal.title}</span><strong className="text-primary">{goal.completed ? "Ready" : goal.current + "/" + goal.target}</strong>
    </Link>)}</>;
  }

  return (
    <Card>
      <CardHeader className="gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-4 w-4 text-primary" />
            Goals & Progress
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">Short-term goals generated from your current songs, releases, schedule, wellness, and audience.</p>
        </div>
        <Button asChild size="sm" variant="outline"><Link to="/song-manager">Catalog</Link></Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <PageLoadingState title="Loading goals" description="Checking your next best milestones..." />
        ) : error ? (
          <PageErrorState title="Goals could not be loaded" description="Your dashboard is still available while goals refresh." onRetry={() => void refetch()} />
        ) : goals.length === 0 ? (
          <PageEmptyState title="Start your first music goal" description="Write a song or book an activity and your dashboard goals will update around that progress." action={<Button asChild size="sm"><Link to="/booking/songwriting">Start songwriting</Link></Button>} />
        ) : goals.map((goal) => {
          const pct = Math.min(100, Math.round((goal.current / goal.target) * 100));
          return (
            <div key={goal.id} className="rounded-lg border bg-card/50 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{goal.title}</h3>
                    {goal.completed && <Badge variant="secondary">Ready</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{goal.description}</p>
                </div>
                <Button asChild size="sm" variant={goal.completed ? "outline" : "default"} className="shrink-0"><Link to={goal.href}>{goal.cta}</Link></Button>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">{goal.progressLabel}</p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
};

const InviteFriendsCard = ({ profileId }: { profileId?: string }) => {
  const { data } = useQuery({
    queryKey: ["dashboard-referral-summary", profileId],
    enabled: !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const [{ data, error }] = await Promise.all([
        (supabase as any).rpc("get_referral_dashboard", { p_profile_id: profileId }),
        (supabase as any).rpc("refresh_referral_progress_notifications"),
      ]);
      if (error) throw error;
      return data as { stats?: { qualified?: number; joined?: number } };
    },
  });
  const qualified = data?.stats?.qualified ?? 0;
  const next = qualified < 5 ? 5 : qualified < 10 ? 10 : qualified < 25 ? 25 : null;

  return (
    <Card>
      <CardHeader className="gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base"><UserPlus className="h-4 w-4 text-primary" />Grow the RockMundo scene</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Invite musicians you know. Qualified recruits earn rewards and unlock permanent promoter titles.
          </p>
        </div>
        <div className="flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link to="/social/players/discover?mode=musicians">Find musicians</Link></Button><Button asChild size="sm"><Link to="/social/referrals">Invite friends</Link></Button></div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">{qualified} qualified</Badge>
          {next ? <span className="text-muted-foreground">{next - qualified} more to your next promoter milestone.</span> : <span className="text-muted-foreground">RockMundo Ambassador milestone reached.</span>}
        </div>
      </CardContent>
    </Card>
  );
};

const UpcomingSchedulePanel = ({ currentDate, userId }: { currentDate: Date; userId?: string }) => (
  <Card>
    <CardHeader className="gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-4 w-4 text-primary" />
          Today’s Schedule
        </CardTitle>
      </div>
      <Button asChild size="sm" variant="outline"><Link to="/schedule">Open full schedule</Link></Button>
    </CardHeader>
    <CardContent>
      {!userId ? <PageLoadingState title="Loading schedule" description="Preparing your upcoming activities..." /> : <DaySchedule date={currentDate} userId={userId} />}
    </CardContent>
  </Card>
);

const NotificationsPanel = ({ userId, profileId }: { userId?: string; profileId?: string }) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["dashboard-command-notifications", userId, profileId],
    enabled: !!userId && !!profileId,
    staleTime: 30_000,
    queryFn: async () => {
      const [inboxResult, notificationsResult] = await Promise.all([
        supabase
          .from("player_inbox")
          .select("metadata")
          .eq("user_id", userId!)
          .eq("is_read", false)
          .eq("is_archived", false),
        fetchUnreadCharacterNotifications(userId!, profileId!),
      ]);
      if (inboxResult.error) throw inboxResult.error;
      const inboxCount = (inboxResult.data ?? []).filter((row: any) =>
        row?.metadata?.profile_id === profileId || row?.metadata?.scope === "account"
      ).length;
      return { inbox: inboxCount, notifications: notificationsResult.length };
    },
  });

  return (
    <Card>
      <CardHeader className="gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-primary" />
            Notifications
          </CardTitle>
        </div>
        <Button asChild size="sm" variant="outline"><Link to="/inbox">Open inbox</Link></Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <PageLoadingState title="Loading notifications" description="Checking inbox and alert queues..." />
        ) : error ? (
          <PageErrorState title="Notifications could not be loaded" description="Your inbox is still available from the main navigation." onRetry={() => void refetch()} />
        ) : (data?.inbox ?? 0) + (data?.notifications ?? 0) === 0 ? (
          <PageEmptyState title="No notifications waiting" description="New inbox items, alerts, and character messages will appear here." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <StatusMetric label="Unread inbox" value={data?.inbox ?? 0} icon={Bell} />
            <StatusMetric label="Unread alerts" value={data?.notifications ?? 0} icon={Bell} />
          </div>
        )}
        <CharacterUnreadWidget />
      </CardContent>
    </Card>
  );
};

const DASHBOARD_TABS = ["profile", "goals", "character", "stats", "fame", "behavior", "schedule", "alerts", "activity"] as const;

function PersonalDetails({ children }: { children: React.ReactNode }) {
  if (!uiV2Class) return <>{children}</>;
  return <details className="rounded-lg border bg-card p-3">
    <summary className="cursor-pointer text-sm font-medium">Personalised overview and recommendations</summary>
    <div className="mt-3 space-y-3">{children}</div>
  </details>;
}

const DashboardContent = () => {
  const {
    user
  } = useAuth();
  const {
    profile,
    currentCity,
    xpWallet,
    refetch
  } = useGameData();
  const { t } = useTranslation();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [activeTab, setActiveTab] = useSectionTab("profile", DASHBOARD_TABS);
  const heroData = useDashboardHeroData(profile?.id, user?.id);
  const sectionData = useDashboardSectionData(profile?.id);
  const homeFinance = useQuery({
    queryKey: ["home-finance-summary", profile?.id],
    enabled: !!profile?.id && activeTab === "profile",
    queryFn: () => fetchFinanceCommandCenter(1, profile!.id),
    staleTime: 60_000,
    select: data => ({ cash: fromMinorUnits(data.summary.cashMinor), net: fromMinorUnits(data.summary.monthlyIncomeMinor - data.summary.monthlyExpensesMinor), currency: data.currencyCode }),
  });
  const [wellnessOpen, setWellnessOpen] = useState(false);
  const wellnessTrigger = useRef<HTMLElement | null>(null);
  const [sceneOpen, setSceneOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyDismissed, setSurveyDismissed] = useState(false);
  const [shareMoment, setShareMoment] = useState<CharacterProfileShareMoment | null>(null);
  const { shouldShowSurvey, questions: surveyQuestions, surveyConfig, submitSurvey, isSubmitting: isSurveySubmitting } = usePlayerSurvey();

  const weekStart = useMemo(() => startOfWeek(currentDate, {
    weekStartsOn: 1
  }), [currentDate]);
  const weekDays = useMemo(() => Array.from({
    length: 7
  }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const {
    data: achievements,
    isLoading: achievementsLoading,
    error: achievementsError,
    refetch: refetchAchievements,
  } = useQuery({
    queryKey: ["player-achievements", profile?.id],
    queryFn: async (): Promise<any[]> => {
      if (!profile?.id) return [];
      const client: any = supabase;
      const result = await client
        .from("player_achievements")
        .select("id, unlocked_at, achievements(name, description, icon, rarity)")
        .eq("profile_id", profile.id)
        .order("unlocked_at", { ascending: false })
        .limit(30);
      if (result.error) throw result.error;
      return result.data || [];
    },
    enabled: !!profile?.id && activeTab === "activity",
    staleTime: 60_000,
  });


  return <StandardPageLayout
      title={t('dashboard.title')}
      subtitle={`${t('dashboard.welcome')}, ${(profile as any)?.display_name || (profile as any)?.username || "Player"}`}
      icon={User}
      bareContent
      secondaryActions={
        <>
          <Button asChild size="sm" variant="outline"><Link to="/social/share-studio"><Share2 className="mr-1 h-4 w-4" />Share</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/schedule">Schedule</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/statistics">Statistics</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/inbox">Inbox</Link></Button>
        </>
      }
    >
      <PlayerSurveyModal
        key={`${user?.id}:${surveyConfig?.round}:${surveyConfig?.questions_per_session}`}
        open={surveyOpen && shouldShowSurvey && surveyQuestions.length > 0}
        onClose={() => { setSurveyOpen(false); setSurveyDismissed(true); }}
        questions={surveyQuestions}
        onSubmit={async (answers) => {
          await submitSurvey(answers);
          setSurveyOpen(false);
          void refetch();
        }}
        isSubmitting={isSurveySubmitting}
      />

      <HalloweenDashboardBanner />
      <DebtWarningBanner />
      <GigLocationWarning />


      <Tabs value={activeTab} onValueChange={setActiveTab} className={uiV2Class ? "rm-ui-v2 space-y-2" : "space-y-4"}>
        {uiV2Class ? <TabsList aria-label="Dashboard sections" className="flex flex-wrap h-auto justify-start">
          {DASHBOARD_TABS.map((tab, index) => <TabsTrigger key={tab} value={tab}>{["Today", "Goals", t("common.profile"), "Stats", t("dashboard.fame"), "Lifestyle", t("nav.schedule"), "Alerts", "Activity"][index]}</TabsTrigger>)}
        </TabsList> : <SummaryTabsList label="Dashboard sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <SummaryTab tab="profile" title="Today" icon={Sparkles} value={profile?.health == null ? "Unavailable" : `${profile.health}% health`} description={profile?.energy == null ? "Energy unavailable" : `${profile.energy}% energy · ${currentCity?.name ?? "Location unavailable"}`} />
          <SummaryTab tab="goals" title="Goals" icon={Target} value={heroData.songCountError ? "Unavailable" : heroData.songCountLoading ? "Loading…" : `${heroData.songCount ?? 0} songs`} description="Your catalogue · open your next milestones" />
          <SummaryTab tab="character" title={t('common.profile')} icon={User} value={profile?.display_name || profile?.username || "Unnamed character"} description={profile?.level == null ? "Career level unavailable" : `Career level ${profile.level}/100`} />
          <SummaryTab tab="stats" title="Stats" icon={BarChart3} value={xpWallet?.skill_xp_balance == null ? "Unavailable" : `${xpWallet.skill_xp_balance.toLocaleString()} XP`} description="Available skill XP · attributes and skills" />
          <SummaryTab tab="fame" title={t('dashboard.fame')} icon={Star} value={profile?.fame == null ? "Unavailable" : `${profile.fame.toLocaleString()} fame`} description={profile?.fans == null ? "Fan count unavailable" : `${profile.fans.toLocaleString()} fans`} />
          <SummaryTab tab="behavior" title="Lifestyle" icon={Flame} value={sectionData.lifestyle.isError ? "Unavailable" : sectionData.lifestyle.isPending ? "Loading…" : sectionData.lifestyle.data?.partying_intensity ?? "Not set"} description={sectionData.lifestyle.data ? `${sectionData.lifestyle.data.travel_comfort} travel · saved preferences` : "Your saved behaviour preferences"} />
          <SummaryTab tab="schedule" title={t('nav.schedule')} icon={Calendar} value={panelValue(sectionData.schedule, "activities today")} description={heroData.gigsError ? "Gig count unavailable" : heroData.gigsLoading ? "Loading gigs…" : `${heroData.pendingGigsToday} band gigs today`} />
          <SummaryTab tab="alerts" title="Alerts" icon={Bell} value={heroData.unreadError ? "Unavailable" : heroData.unreadLoading ? "Loading…" : `${heroData.unreadCount} unread alerts`} description={heroData.inboxError ? "Inbox unavailable" : heroData.inboxLoading ? "Loading inbox…" : `${heroData.unreadInbox} unread inbox items`} />
          <SummaryTab tab="activity" title="Activity" icon={ActivityIcon} value={panelValue(sectionData.achievements, "unlocked badges")} description="Earned achievements and recent progress" />
        </SummaryTabsList>}

        {/* Today — snapshot, briefing and what to do next */}
        <TabsContent value="profile" className="space-y-4">
          <GettingStartedPanel profile={profile} userId={user?.id} accountCreatedAt={user?.created_at} />
          {uiV2Class && profile?.id && user?.id && <DashboardToday
            profileId={profile.id} userId={user.id} memberships={heroData.memberships}
            artist={{ name: profile.display_name || profile.username, city: currentCity?.name,
              fame: profile.fame, fans: profile.fans, level: profile.level, xp: xpWallet?.skill_xp_balance }}
            objectives={<GoalsProgressPanel compact profile={profile} userId={user.id} />}
          />}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
            <UpcomingSchedulePanel currentDate={new Date()} userId={user?.id} />
            <TodaysBriefing profile={profile} userId={user?.id} />
          </div>
          <PersonalDetails>
          <PersonalisedOverview key={user?.id ?? "guest"} accountId={user?.id} panels={[
              { id: "wellness", label: "Wellness", content: (<OverviewPanel title="Wellness" icon={Heart} onClick={() => { wellnessTrigger.current = document.activeElement as HTMLElement; setWellnessOpen(true); }} value={profile?.health == null ? "—" : `Health ${profile.health}%`} description={profile?.energy == null ? "View your condition" : `Energy ${profile.energy}%`} />) },
              { id: "music", label: "Music", content: (<OverviewPanel title="Music" icon={Music2} to="/music" value={heroData.projectError ? "Unavailable" : heroData.projectLoading ? "Loading…" : heroData.currentProject?.title ?? "No active project"} description={heroData.songCountError || heroData.songCountLoading || heroData.songCount == null ? "Songs, practice, recording and releases" : `${heroData.songCount} songs in catalogue`} />) },
              { id: "band", label: "My band", content: (<OverviewPanel title="My band" icon={Users} to="/band" value={!profile?.id || heroData.memberships.isError ? "Unavailable" : heroData.memberships.isPending ? "Loading…" : `${heroData.memberships.data?.length ?? 0} active memberships`} description="Members, chemistry and equipment" />) },
              { id: "live", label: "Live performances", content: (<OverviewPanel title="Live performances" icon={Mic2} to="/band/gigs" value={!profile?.id || heroData.gigsError ? "Unavailable" : heroData.gigsLoading ? "Loading…" : `${heroData.pendingGigsToday} gigs today`} description="Scheduled or live shows today" />) },
              { id: "finances", label: "Finances", content: (<OverviewPanel title="Finances" icon={Wallet} to="/career/finances" value={!profile?.id || homeFinance.isError ? "Unavailable" : homeFinance.isPending || !homeFinance.data ? "Loading…" : formatMoney(homeFinance.data.cash, homeFinance.data.currency)} description={homeFinance.isSuccess ? `${formatMoney(homeFinance.data.net, homeFinance.data.currency)} average monthly net flow · wallet cash` : "Personal wallet cash and cash flow"} />) },
              { id: "fame", label: "Fame & fans", content: (<OverviewPanel title="Fame & fans" icon={Star} onClick={() => setActiveTab("fame")} value={profile?.fans == null ? "Unavailable" : `${profile.fans.toLocaleString()} fans`} description={profile?.fame == null ? "Audience and reputation breakdown" : `Fame ${profile.fame.toLocaleString()}`} />) },
              { id: "skills", label: "Skills & progression", content: (<OverviewPanel title="Skills & progression" icon={Trophy} to="/skills" value={xpWallet?.skill_xp_balance == null ? "Unavailable" : `${xpWallet.skill_xp_balance.toLocaleString()} XP`} description={profile?.level == null ? "Experience, skills and development" : `Career level ${profile.level}/100`} />) },
              { id: "social", label: "Social & inbox", content: (<OverviewPanel title="Social & inbox" icon={MessageSquare} to="/inbox" value={!profile?.id || !user?.id || heroData.inboxError ? "Unavailable" : heroData.inboxLoading ? "Loading…" : `${heroData.unreadInbox} unread inbox items`} description="Inbox updates (not direct messages)" />) },
              { id: "world", label: "World", content: (<OverviewPanel title="World" icon={Globe} to="/world-map" value={currentCity?.name ?? "—"} description="Location, cities and travel" />) },
          ]} />
          <DashboardHero profile={profile} userId={user?.id} data={heroData} compactOverview />
          </PersonalDetails>
          {!uiV2Class && <DashboardQuickActions />}
          <details open={sceneOpen} onToggle={(event) => setSceneOpen(event.currentTarget.open)} className="rounded-lg border bg-card p-3"><summary className="cursor-pointer text-sm font-medium">Current activity scene</summary>{sceneOpen && <div className="mt-3"><ActivityScene userId={user?.id} /></div>}</details>
          <details open={extrasOpen} onToggle={(event) => setExtrasOpen(event.currentTarget.open)} className="rounded-lg border bg-card p-4"><summary className="cursor-pointer text-sm font-medium">Community, rewards and extras</summary>{extrasOpen && <div className="mt-4 space-y-4">
          <VipTrialPrompt />
          <CareerResumeCard userId={user?.id} profileId={profile?.id} />
          <ReferralWelcomeCard profileId={profile?.id} />
          <PlayerFeedbackPulseCard userId={user?.id} />
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Music2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="space-y-1">
                  <p className="font-semibold">Weekly Community Challenges</p>
                  <p className="text-sm text-muted-foreground">
                    Join the weekly shared objective. Song Spotlight remains available every week.
                  </p>
                </div>
              </div>
              <Button size="sm" asChild><Link to="/songwriting#weekly-song-spotlight">Song Spotlight</Link></Button>
            </CardContent>
            <CardContent className="pt-0"><WeeklyCommunityGoal userId={user?.id} showFeatured /></CardContent>
          </Card>
          {shouldShowSurvey && !surveyDismissed && surveyQuestions.length > 0 && (
            <Card className="border-primary/20">
              <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <MessageSquareHeart className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div className="space-y-1">
                    <p className="font-semibold">Help shape RockMundo</p>
                    <p className="text-sm text-muted-foreground">
                      Tell us what's working and what we should improve. Complete the optional survey for {SURVEY_REWARD.xp.toLocaleString()} XP and {SURVEY_REWARD.ap} Attribute Points.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setSurveyDismissed(true)}>Later</Button>
                  <Button size="sm" onClick={() => setSurveyOpen(true)}>Give feedback</Button>
                </div>
              </CardContent>
            </Card>
          )}
          <InviteFriendsCard profileId={profile?.id} />
          </div>}</details>

        </TabsContent>

        {/* Goals — objectives and manager advice */}
        <TabsContent value="goals" className="space-y-4">
          <GoalsProgressPanel profile={profile} userId={user?.id} />
          <ManagerRecommendationsPanel profile={profile} userId={user?.id} />
        </TabsContent>

        {/* Character — identity, reputation and membership */}
        <TabsContent value="character" className="space-y-4">
          <CharacterIdentityCard />
          <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/my-character">Manage character</Link></Button><Button asChild variant="outline"><Link to="/character/skills">Skills & progression</Link></Button></div>
          <div className="grid gap-4 xl:grid-cols-2">
            <ReputationCard />
            <VipStatusCard />
          </div>
        </TabsContent>

        {/* Stats Tab — detailed overview and location */}
        <TabsContent value="stats" className="space-y-4">
          {currentCity && (
            <LocationHeader
              cityName={currentCity.name}
              country={currentCity.country}
              cityId={currentCity.id}
              musicScene={currentCity.music_scene}
              timezone={currentCity.timezone}
            />
          )}
          <DashboardOverviewTabs profile={profile} currentCity={currentCity} />
        </TabsContent>

        {/* Alerts — notifications and world news */}
        <TabsContent value="alerts" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-2">
            <NotificationsPanel userId={user?.id} profileId={profile?.id} />
            <WorldNewsList limit={6} showViewAllLink />
          </div>
        </TabsContent>


        {/* Fame & Fans Tab */}
        <TabsContent value="fame" className="space-y-4">
          <CharacterFameOverview />
        </TabsContent>

        {/* Behavior/Lifestyle Tab */}
        <TabsContent value="behavior" className="space-y-4">
          <BehaviorSettingsTab />
        </TabsContent>

        {/* Schedule Tab */}
        <TabsContent value="schedule" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between flex-wrap gap-4">
                <CardTitle>{t('nav.schedule')}</CardTitle>
                <Button asChild size="sm" variant="outline">
                  <Link to="/schedule">Open full schedule</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" aria-label={viewMode === "day" ? "Previous day" : "Previous week"} onClick={() => setCurrentDate(addDays(currentDate, viewMode === 'day' ? -1 : -7))}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setCurrentDate(new Date())}>
                    {t('common.today')}
                  </Button>
                  <Button size="sm" variant="outline" aria-label={viewMode === "day" ? "Next day" : "Next week"} onClick={() => setCurrentDate(addDays(currentDate, viewMode === 'day' ? 1 : 7))}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                
                <div className="flex gap-2">
                  <Button size="sm" variant={viewMode === 'day' ? 'default' : 'outline'} onClick={() => setViewMode('day')}>
                    <Calendar className="h-4 w-4 mr-1" />
                    {t('dashboard.day', 'Day')}
                  </Button>
                  <Button size="sm" variant={viewMode === 'week' ? 'default' : 'outline'} onClick={() => setViewMode('week')}>
                    <CalendarDays className="h-4 w-4 mr-1" />
                    {t('dashboard.week', 'Week')}
                  </Button>
                </div>
              </div>

              {viewMode === 'day' ? <DaySchedule date={currentDate} userId={user?.id} /> : <Tabs value={formatDate(currentDate, 'yyyy-MM-dd')} onValueChange={(value) => { const selected = weekDays.find(day => formatDate(day, 'yyyy-MM-dd') === value); if (selected) setCurrentDate(selected); }} className="w-full">
                  <TabsList className="w-full grid grid-cols-7 h-auto">
                    {weekDays.map(day => <TabsTrigger key={day.toISOString()} value={formatDate(day, 'yyyy-MM-dd')} className="flex min-w-0 flex-col px-1 py-2">
                        <span className="text-xs">{formatDate(day, 'EEE')}</span>
                        <span className="text-lg font-bold">{formatDate(day, 'd')}</span>
                      </TabsTrigger>)}
                  </TabsList>
                  {weekDays.map(day => <TabsContent key={day.toISOString()} value={formatDate(day, 'yyyy-MM-dd')}>
                      <DaySchedule date={day} userId={user?.id} />
                    </TabsContent>)}
                </Tabs>}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity Tab — recent activity + achievements */}
        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.recentActivity')}</CardTitle>
            </CardHeader>
            <CardContent>
              <RecentActivitySection userId={user?.id} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Trophy className="h-4 w-4 text-primary" />
                {t('awards.achievements')}
                {achievements && achievements.length > 0 && (
                  <Badge variant="secondary" className="ml-1">{achievements.length}</Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {achievementsLoading ? (
                <PageLoadingState
                  title="Loading achievements"
                  description="Checking your latest milestones..."
                />
              ) : achievementsError ? (
                <PageErrorState
                  title="Achievements could not be loaded"
                  description="Your milestone list is temporarily unavailable."
                  onRetry={() => void refetchAchievements()}
                />
              ) : !achievements || achievements.length === 0 ? (
                <PageEmptyState
                  title="No achievements unlocked yet"
                  description={t('dashboard.noAchievements', 'Keep playing to earn achievements!')}
                />
              ) : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {achievements.map((achievement: any) => <div key={achievement.id} className="border rounded-lg p-4 hover:bg-accent/50 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="text-3xl">{achievement.achievements?.icon || "🏆"}</div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-sm">{achievement.achievements?.name}</h3>
                          <p className="text-xs text-muted-foreground mt-1">
                            {achievement.achievements?.description}
                          </p>
                          <p className="text-xs text-muted-foreground mt-2">
                            Unlocked {formatDistanceToNow(new Date(achievement.unlocked_at), {
                        addSuffix: true
                      })}
                          </p>
                          {["epic", "legendary", "mythic"].includes(String(achievement.achievements?.rarity || "").toLowerCase()) && (
                            <Button size="sm" variant="ghost" className="mt-2 h-7 px-2" onClick={async () => {
                              const key = "rockmundo_achievement_referral_share_at";
                              if (referralShareOnCooldown(key)) {
                                toast.info("You shared an achievement recently. Try again later.");
                                return;
                              }
                              const { data, error } = await (supabase as any).rpc("get_referral_dashboard", { p_profile_id: profile?.id });
                              if (error || !data?.code) {
                                toast.error("Could not prepare your referral link");
                                return;
                              }
                              setShareMoment({ version: 1, type: "achievement", id: achievement.id, eyebrow: `${String(achievement.achievements?.rarity || "Achievement").toUpperCase()} ACHIEVEMENT`, headline: achievement.achievements?.name || "Achievement unlocked", subheadline: achievement.achievements?.description || "A new RockMundo milestone", metrics: [{ label: "Unlocked", value: formatDistanceToNow(new Date(achievement.unlocked_at), { addSuffix: true }) }], destinationUrl: `${window.location.origin}/career/achievements?source=achievement_share`, referralCode: data.code, shareCooldownKey: key, createdAt: new Date().toISOString() });
                            }}><Share2 className="mr-1.5 h-3.5 w-3.5" />Share milestone</Button>
                          )}
                        </div>
                      </div>
                    </div>)}
                </div>}
            </CardContent>
          </Card>

        </TabsContent>
      </Tabs>
      <DetailDrawer open={wellnessOpen} onOpenChange={setWellnessOpen} title="Wellness" description="Your active character’s current condition." returnFocus={() => wellnessTrigger.current?.focus()}>
        <DetailMetricList metrics={[
          { label: "Health", value: profile?.health == null ? null : `${profile.health}%` },
          { label: "Energy", value: profile?.energy == null ? null : `${profile.energy}%` },
        ]} />
        <Button asChild className="w-full"><Link to="/wellness" onClick={() => setWellnessOpen(false)}>Open full wellness management</Link></Button>
      </DetailDrawer>
      {shareMoment && <AvatarShareStudio moment={shareMoment} open={true} onOpenChange={(open) => { if (!open) setShareMoment(null); }} />}
    </StandardPageLayout>;
};
const Dashboard = () => {
  const { user } = useAuth();
  const { profileId, isLoading, error } = useActiveProfile();
  const { profile, loading } = useGameData();
  if (error) return <PageErrorState title="Character unavailable" description="Your active character could not be verified." />;
  if (isLoading || loading || (profileId && profile?.id !== profileId)) return <PageLoadingState title="Loading your character" />;
  if (!profileId || !user?.id) return <PageEmptyState title="No active character" description="Choose a character to view your dashboard." />;
  return <DashboardContent key={`${user.id}:${profileId}`} />;
};
export default Dashboard;
