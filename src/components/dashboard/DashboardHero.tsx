import { fetchUnreadCharacterNotifications } from "@/lib/unreadNotifications";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Coins,
  Users,
  Music2,
  Target,
  Bell,
  Trophy,
  Sparkles,
  ArrowRight,
  Flame,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { getSongwritingProgressPercent, OPEN_SONGWRITING_PROJECT_STATUSES } from "@/lib/songwritingProgress";

interface DashboardHeroProps {
  profile: any;
  userId?: string | null;
  data?: ReturnType<typeof useDashboardHeroData>;
  compactOverview?: boolean;
}

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

interface NextBestAction {
  label: string;
  description: string;
  to: string;
  cta: string;
  icon: typeof Sparkles;
  tone?: "danger" | "warning" | "info" | "success";
}

export function buildNextActions(
  profile: any,
  opts: {
    unread: number;
    unreadInbox: number;
    pendingGigsToday: number;
    pendingOffers: number;
    currentProject: any;
    songCount: number | null;
  },
): NextBestAction[] {
  const energy = profile?.energy ?? 100;
  const health = profile?.health ?? 100;
  const fame = profile?.fame ?? 0;
  const cash = profile?.cash ?? 0;
  const out: NextBestAction[] = [];

  if (health < 30)
    out.push({
      label: "Rest up — health critical",
      description: "Sleep or visit a clinic.",
      to: "/wellness",
      cta: "Recover",
      icon: Flame,
      tone: "danger",
    });
  if (energy < 25)
    out.push({
      label: "Refill energy",
      description: "Low energy hurts every action.",
      to: "/schedule",
      cta: "Plan recovery",
      icon: Flame,
      tone: "warning",
    });
  if (opts.pendingGigsToday > 0)
    out.push({
      label: `${opts.pendingGigsToday} gig${opts.pendingGigsToday === 1 ? "" : "s"} today`,
      description: "Get to the venue and warm up.",
      to: "/gig-booking",
      cta: "Open gigs",
      icon: Music2,
      tone: "info",
    });
  if (opts.pendingOffers > 0)
    out.push({
      label: `${opts.pendingOffers} pending offer${opts.pendingOffers === 1 ? "" : "s"}`,
      description: "Review and accept new bookings.",
      to: "/gig-booking",
      cta: "Review",
      icon: Bell,
      tone: "info",
    });
  if (opts.unreadInbox > 0)
    out.push({
      label: `${opts.unreadInbox} unread message${opts.unreadInbox === 1 ? "" : "s"}`,
      description: "Check your inbox.",
      to: "/inbox",
      cta: "Open inbox",
      icon: Bell,
      tone: "info",
    });
  if (opts.unread > 0 && opts.unreadInbox === 0)
    out.push({
      label: `${opts.unread} new alert${opts.unread === 1 ? "" : "s"}`,
      description: "Tap the bell for details.",
      to: "/inbox",
      cta: "View",
      icon: Bell,
      tone: "info",
    });
  if (opts.currentProject)
    out.push({
      label: `Continue “${opts.currentProject.title || "your song"}”`,
      description: `${getSongwritingProgressPercent(opts.currentProject)}% complete. Pick up where you left off.`,
      to: "/songwriting",
      cta: "Continue songwriting",
      icon: Music2,
      tone: "success",
    });
  if (!opts.currentProject && opts.songCount === 0)
    out.push({
      label: "Start your first song",
      description: "Create a songwriting project to begin building your music career.",
      to: "/songwriting",
      cta: "Create a song",
      icon: Music2,
      tone: "success",
    });
  if (fame < 100)
    out.push({
      label: "Book a gig",
      description: "Perform to grow fame.",
      to: "/gig-booking",
      cta: "Find gigs",
      icon: Sparkles,
      tone: "success",
    });
  if (cash < 500)
    out.push({
      label: "Earn quick cash",
      description: "Take a side job to top up.",
      to: "/booking/work",
      cta: "Find work",
      icon: Coins,
      tone: "warning",
    });
  if (out.length === 0)
    out.push({
      label: "Write a new hit",
      description: "Keep the momentum going.",
      to: "/booking/songwriting",
      cta: "Start writing",
      icon: Music2,
      tone: "success",
    });
  if (out.length < 3) {
    if (!out.find((a) => a.to === "/rehearsals"))
      out.push({
        label: "Rehearse your music",
        description: "Find rehearsal options and prepare your music.",
        to: "/rehearsals",
        cta: "Schedule",
        icon: Music2,
        tone: "success",
      });
    if (!out.find((a) => a.to === "/release-manager"))
      out.push({
        label: "Plan a release",
        description: "Turn finished songs into income.",
        to: "/release-manager",
        cta: "Open",
        icon: Trophy,
        tone: "success",
      });
  }
  return out.slice(0, 4);
}

const toneRing: Record<NonNullable<NextBestAction["tone"]>, string> = {
  danger: "border-destructive/50 bg-destructive/10 text-destructive",
  warning:
    "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  info: "border-primary/40 bg-primary/10 text-primary",
  success:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
};

export function useDashboardHeroData(profileId: string | undefined, userId?: string | null, enabled = true) {
  const { data: unreadCount = 0, isError: unreadError, isLoading: unreadLoading } = useQuery({
    queryKey: ["dashboard-unread", userId, profileId],
    enabled: enabled && !!userId && !!profileId,
    queryFn: async () => {
      return (await fetchUnreadCharacterNotifications(userId!, profileId!)).length;
    },
  });

  const { data: unreadInbox = 0, isError: inboxError, isLoading: inboxLoading } = useQuery({
    queryKey: ["dashboard-unread-inbox", userId, profileId],
    enabled: enabled && !!userId && !!profileId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("player_inbox")
        .select("metadata")
        .eq("user_id", userId)
        .eq("is_read", false)
        .eq("is_archived", false);
      if (error) throw error;
      if (!profileId) throw new Error("No active character");
      // Match Inbox page filtering. Untagged legacy rows are not safe to assign
      // to whichever character happens to be active.
      return (data ?? []).filter((m: any) => {
        const pid = m?.metadata?.profile_id;
        return pid === profileId || m?.metadata?.scope === "account";
      }).length;
    },
    staleTime: 30_000,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const localDay = new Date().toDateString();
  const memberships = useQuery({
    queryKey: ["dashboard-active-band-memberships", profileId],
    enabled: enabled && !!profileId,
    staleTime: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.from("band_members").select("band_id").eq("profile_id", profileId!).eq("member_status", "active");
      if (error) throw error;
      return [...new Set((data ?? []).map(row => row.band_id).filter(Boolean))].sort();
    },
  });
  const { data: pendingGigsToday = 0, isError: gigsError, isLoading: gigsLoading } = useQuery({
    queryKey: ["dashboard-gigs-today", profileId, localDay, memberships.data],
    enabled: enabled && !!profileId && memberships.isSuccess,
    staleTime: 60_000,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const bandIds = memberships.data ?? [];
      if (bandIds.length === 0) return 0;
      const { count, error } = await (supabase as any)
        .from("gigs")
        .select("id", { count: "exact", head: true })
        .in("band_id", bandIds)
        .in("status", ["scheduled", "in_progress"])
        .gte("scheduled_date", start.toISOString())
        .lte("scheduled_date", end.toISOString());
      if (error) throw error;
      return count ?? 0;
    },
  });

  const { data: pendingOffers = 0, isError: offersError } = useQuery({
    queryKey: ["dashboard-pending-offers", profileId, memberships.data],
    enabled: enabled && !!profileId && memberships.isSuccess,
    staleTime: 60_000,
    queryFn: async () => {
      const bandIds = memberships.data ?? [];
      if (bandIds.length === 0) return 0;
      const { count, error } = await (supabase as any)
        .from("gig_offers")
        .select("id", { count: "exact", head: true })
        .in("band_id", bandIds)
        .eq("status", "pending");
      if (error) throw error;
      return count ?? 0;
    },
  });

  const { data: currentProject, isError: projectError, isLoading: projectLoading } = useQuery({
    queryKey: ["dashboard-current-project", profileId],
    enabled: enabled && !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("songwriting_projects")
        .select("id, title, music_progress, lyrics_progress, status")
        .eq("profile_id", profileId)
        .in("status", [...OPEN_SONGWRITING_PROJECT_STATUSES])
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: songCount = null, isError: songCountError, isLoading: songCountLoading } = useQuery({
    queryKey: ["dashboard-song-count", profileId],
    enabled: enabled && !!profileId,
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from("songs")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", profileId!);
      if (error) throw error;
      return count ?? 0;
    },
    staleTime: 60_000,
  });

  const { data: recentAchievements = [] } = useQuery({
    queryKey: ["dashboard-recent-achievements", profileId],
    enabled: enabled && !!profileId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("player_achievements")
        .select("id, unlocked_at, achievements(name, icon, rarity)")
        .eq("profile_id", profileId)
        .order("unlocked_at", { ascending: false })
        .limit(3);
      return data ?? [];
    },
  });


  return { memberships, unreadCount, unreadError, unreadLoading, unreadInbox, inboxError, inboxLoading, pendingGigsToday, gigsError: gigsError || memberships.isError, gigsLoading: gigsLoading || memberships.isPending, pendingOffers, offersError: offersError || memberships.isError, currentProject, projectError, projectLoading, songCount, songCountError, songCountLoading, recentAchievements };
}

export const DashboardHero = ({ profile, userId, data: suppliedData, compactOverview = false }: DashboardHeroProps) => {
  const fallbackData = useDashboardHeroData(profile?.id, userId, !suppliedData);
  const data = suppliedData ?? fallbackData;

  const { unreadCount, unreadError, unreadLoading, unreadInbox, inboxError, inboxLoading, pendingGigsToday, gigsError, pendingOffers, offersError, currentProject, projectError, projectLoading, songCount, songCountError, recentAchievements } = data;

  const actions = useMemo(
    () =>
      buildNextActions(profile, {
        unread: unreadCount,
        unreadInbox,
        pendingGigsToday,
        pendingOffers,
        currentProject,
        songCount,
      }),
    [
      profile,
      unreadCount,
      unreadInbox,
      pendingGigsToday,
      pendingOffers,
      currentProject,
      songCount,
    ],
  );
  const primary = actions[0];
  const rest = actions.slice(1);

  const cash = profile?.cash ?? 0;
  const fans = profile?.fans ?? 0;
  const fame = profile?.fame ?? 0;
  const rawLevel = profile?.level == null ? NaN : Number(profile.level);
  const level = Number.isFinite(rawLevel) ? Math.max(1, Math.min(100, Math.trunc(rawLevel))) : null;

  const goals = [
    {
      icon: Trophy,
      label: "Career level",
      value: level ?? 0,
      hint: level === null ? "Unavailable" : level === 100 ? "Maximum level" : `${level} / 100`,
    },
    {
      icon: Users,
      label: "Fans",
      value: Math.min(100, (fans / 1000) * 100),
      hint: `${compact.format(fans)} / 1K`,
    },
    {
      icon: Sparkles,
      label: "Fame",
      value: Math.min(100, (fame / 500) * 100),
      hint: `${compact.format(fame)} / 500`,
    },
  ];

  const PrimaryIcon = primary.icon;

  return (
    <div className="space-y-4">
      {(unreadError || inboxError || gigsError || offersError || projectError || songCountError) && <p role="status" className="text-sm text-muted-foreground">Some recommendations may be incomplete because an update could not be loaded.</p>}
      {/* Next Best Action — dominant CTA + ranked follow-ups */}
      <Card className="relative overflow-hidden rounded-2xl border-primary/25 bg-gradient-to-br from-primary/15 via-card to-card">
        <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/20 blur-3xl" />
        <CardContent className="relative p-5 sm:p-6 space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0">
              <div className="rounded-xl bg-primary/20 p-3 text-primary flex-shrink-0">
                <PrimaryIcon className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-primary">
                  Your next move
                </p>
                <h2 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight break-words">
                  {primary.label}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {primary.description}
                </p>
              </div>
            </div>
            <Button asChild size="lg" className="w-full sm:w-auto gap-2 sm:shrink-0">
              <Link to={primary.to}>
                {primary.cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          {rest.length > 0 && (
            <details className="rounded-xl border border-border/60 p-3"><summary className="cursor-pointer text-sm font-medium">More suggested actions ({rest.length})</summary><div className="mt-3 grid gap-2 sm:grid-cols-2">
              {rest.map((a) => {
                const RowIcon = a.icon;
                return (
                  <Link
                    key={`${a.label}-${a.to}`}
                    to={a.to}
                    className={cn(
                      "group flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors hover:bg-background/60",
                      toneRing[a.tone ?? "info"],
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <RowIcon className="h-4 w-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium leading-tight break-words text-foreground">
                          {a.label}
                        </p>
                        <p className="text-xs text-muted-foreground break-words">
                          {a.description}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 flex-shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                );
              })}
            </div></details>
          )}
        </CardContent>
      </Card>

      {/* Key stats — money, fans, current project, notifications */}
      {!compactOverview && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile
          icon={Coins}
          label="Cash"
          value={currency.format(cash)}
          tone="success"
        />
        <StatTile
          icon={Users}
          label="Fans"
          value={compact.format(fans)}
          tone="primary"
        />
        <StatTile
          icon={Music2}
          label="Project"
          value={projectError ? "Unavailable" : projectLoading ? "Loading…" : currentProject?.title ?? "None"}
          subtle={
            currentProject
              ? `${getSongwritingProgressPercent(currentProject)}% complete`
              : projectError || projectLoading ? undefined : "Start one"
          }
          tone="accent"
          to="/songwriting"
        />
        <StatTile
          icon={Bell}
          label="Messages & alerts"
          value={inboxError || unreadError ? "Unavailable" : inboxLoading || unreadLoading ? "Loading…" : unreadInbox + unreadCount > 0 ? `${unreadInbox + unreadCount} new` : "Clear"}
          tone={unreadInbox + unreadCount > 0 ? "warning" : "muted"}
          to="/inbox"
        />
      </div>}
      {compactOverview && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><Link className="underline underline-offset-2" to="/inbox">{unreadError || unreadLoading ? "Check alerts" : `${unreadCount} unread alerts`}</Link><span aria-hidden="true">·</span><Link className="underline underline-offset-2" to="/songwriting">{projectError || projectLoading || !currentProject ? "Songwriting" : `${getSongwritingProgressPercent(currentProject)}% writing progress`}</Link></div>}

      {/* Active goals with progress */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
              <Target className="h-4 w-4" />
              Goals
            </h3>
          </div>
          <div className="space-y-3">
            {goals.map((goal) => {
              const GoalIcon = goal.icon;
              return (
                <div key={goal.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium">
                      <GoalIcon className="h-3.5 w-3.5 text-primary" />
                      {goal.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {goal.hint}
                    </span>
                  </div>
                  {goal.label !== "Career level" || level !== null ? <Progress value={goal.value} className="h-2" aria-label={goal.label} /> : null}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Recent achievements */}
      {recentAchievements.length > 0 && (
        <Card>
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                <Trophy className="h-4 w-4" />
                Recent Wins
              </h3>
            </div>
            <div className="flex flex-col gap-2">
              {recentAchievements.map((a: any) => (
                <div
                  key={a.id}
                  className="flex items-center gap-3 rounded-lg border bg-card/50 p-2.5"
                >
                  <div className="text-2xl flex-shrink-0">
                    {a.achievements?.icon ?? "🏆"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {a.achievements?.name ?? "Achievement"}
                    </p>
                    {a.achievements?.rarity && (
                      <Badge
                        variant="outline"
                        className="mt-0.5 text-[10px] capitalize"
                      >
                        {a.achievements.rarity}
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

interface StatTileProps {
  icon: typeof Coins;
  label: string;
  value: string;
  subtle?: string;
  tone?: "success" | "primary" | "accent" | "warning" | "muted";
  to?: string;
}

const toneClasses: Record<NonNullable<StatTileProps["tone"]>, string> = {
  success: "text-emerald-500 bg-emerald-500/10",
  primary: "text-primary bg-primary/10",
  accent: "text-purple-500 bg-purple-500/10",
  warning: "text-amber-500 bg-amber-500/10",
  muted: "text-muted-foreground bg-muted",
};

const StatTile = ({
  icon: Icon,
  label,
  value,
  subtle,
  tone = "muted",
  to,
}: StatTileProps) => {
  const body = (
    <Card
      className={cn(
        "h-full transition-colors",
        to && "hover:bg-accent/40 cursor-pointer",
      )}
    >
      <CardContent className="p-3 sm:p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {label}
          </span>
          <div className={cn("rounded-md p-1.5", toneClasses[tone])}>
            <Icon className="h-3.5 w-3.5" />
          </div>
        </div>
        <div>
          <p className="text-base sm:text-lg font-bold tracking-tight truncate">
            {value}
          </p>
          {subtle && (
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              {subtle}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
};

export default DashboardHero;
