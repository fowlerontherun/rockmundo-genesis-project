import { useBriefing } from "./useBriefing";
import { useState, useMemo } from "react";
import { format, formatDistanceToNow, isAfter } from "date-fns";
import { AlertTriangle, Bell, CalendarClock, ExternalLink, Globe2, HeartPulse, Inbox, Music2, Radio, TrendingUp, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageEmptyState, PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { getNotificationPreview } from "@/lib/notificationModels";

interface TodaysBriefingProps {
  profile: any;
  userId?: string;
}

type BriefingItem = {
  id: string;
  title: string;
  description: string;
  href?: string;
  tone?: "default" | "warning" | "good";
  icon: typeof CalendarClock;
  meta?: string;
  actionLabel?: string | null;
};

export function TodaysBriefing({ profile, userId }: TodaysBriefingProps) {
  const { data, isLoading, error, refetch } = useBriefing(profile?.id, userId);
  const [showAll, setShowAll] = useState(false);
  const items = useMemo<BriefingItem[]>(() => {
    const next: BriefingItem[] = [];
    if ((profile?.health ?? 100) <= 35) next.push({ id: "health", title: "Health needs attention", description: `Health is at ${profile.health}%. Rest before booking high-pressure work.`, href: "/wellness", tone: "warning", icon: HeartPulse });
    if ((profile?.energy ?? 100) <= 35) next.push({ id: "energy", title: "Energy is low", description: `Energy is at ${profile.energy}%. Sleep or recover before rehearsals and gigs.`, href: "/wellness", tone: "warning", icon: Zap });

    data?.activities?.slice(0, 3).forEach((activity: any) => {
      const start = new Date(activity.scheduled_start);
      next.push({
        id: `activity-${activity.id}`,
        title: activity.linked_recording_id ? "Recording session coming up" : activity.title,
        description: `${format(start, "EEE, MMM d h:mm a")}${activity.location ? ` · ${activity.location}` : ""}`,
        href: "/schedule",
        icon: activity.linked_recording_id ? Music2 : CalendarClock,
      });
    });

    if ((data?.unreadInbox ?? 0) > 0) next.push({ id: "inbox", title: "Unread inbox", description: `${data?.unreadInbox} unread message${data?.unreadInbox === 1 ? "" : "s"} waiting.`, href: "/inbox", icon: Inbox });
    getNotificationPreview((data?.notificationPreviews ?? []) as any).forEach((notification) => {
      next.push({
        id: `notification-${notification.id}`,
        title: notification.title,
        description: notification.body,
        href: notification.action_path ?? "/inbox",
        tone: notification.priority === "urgent" || notification.priority === "high" ? "warning" : "default",
        icon: Bell,
        meta: `${notification.categoryLabel} · ${notification.priority} · ${formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}`,
        actionLabel: notification.actionLabel ?? "Open inbox",
      });
    });

    data?.chartEntries?.slice(0, 2).forEach((entry: any) => {
      const song = Array.isArray(entry.songs) ? entry.songs[0] : entry.songs;
      const movement = Number(entry.trend_change ?? 0);
      next.push({
        id: `chart-${entry.id}`,
        title: `${song?.title ?? "Your track"} is charting`,
        description: `#${entry.rank} in ${entry.country ?? "the chart"}${movement !== 0 ? ` · ${movement > 0 ? "up" : "down"} ${Math.abs(movement)}` : ""}.`,
        href: "/country-charts",
        tone: movement > 0 ? "good" : movement < 0 ? "warning" : "default",
        icon: TrendingUp,
      });
    });

    data?.releases?.slice(0, 2).forEach((release: any) => {
      const releaseDate = new Date(release.release_date);
      next.push({
        id: `release-${release.id}`,
        title: isAfter(releaseDate, new Date()) ? "Release scheduled" : "Release day reminder",
        description: `${release.release_type} on ${release.platform_name ?? "streaming"} · ${format(releaseDate, "MMM d")}`,
        href: "/release-manager",
        icon: Radio,
      });
    });

    data?.bandActivity?.slice(0, 2).forEach((activity: any) => {
      next.push({ id: `band-${activity.id}`, title: "Band activity", description: `${activity.description} · ${formatDistanceToNow(new Date(activity.created_at), { addSuffix: true })}`, href: "/band", icon: Users });
    });

    const existingTitles = new Set(next.map((item) => item.title));
    data?.worldNews?.slice(0, 4).forEach((world: any) => {
      if (existingTitles.has(world.title)) return;
      next.push({
        id: `world-${world.id}`,
        title: world.title,
        description: world.description,
        href: world.href ?? "/world-pulse",
        icon: Globe2,
        meta: `World · ${world.category} · ${formatDistanceToNow(new Date(world.timestamp), { addSuffix: true })}`,
        actionLabel: "See world activity",
      });
    });

    return next.slice(0, 10);
  }, [data, profile]);

  if (isLoading) return <PageLoadingState title="Loading today’s briefing" description="Checking your schedule, inbox, charts, releases, band activity, and the wider RockMundo world..." />;
  if (error) return <PageErrorState title="Today’s Briefing could not be loaded" description="The dashboard is still available, but the briefing data could not be refreshed." onRetry={() => void refetch()} />;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><CalendarClock className="h-4 w-4 text-primary" />Today’s Briefing</CardTitle>
            <CardDescription>Your character, band, career, and the biggest things happening around RockMundo today.</CardDescription>
          </div>
          {items.length > 0 && <Badge variant="secondary">{items.length}</Badge>}
        </div>
      </CardHeader>
      <CardContent>
        {data?.partialFailure && <p role="status" className="mb-3 text-sm text-muted-foreground">Some updates are temporarily unavailable. <Button variant="link" size="sm" onClick={() => void refetch()}>Retry</Button></p>}
        {items.length === 0 ? (
          <PageEmptyState title={data?.partialFailure ? "No available updates" : "A quiet day so far"} description={data?.partialFailure ? "Some sources failed to load; check the schedule and inbox directly." : "No urgent personal updates or major world activity need your attention yet."} />
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {(showAll ? items : items.slice(0, 4)).map((item) => {
              const Icon = item.icon;
              const row = <div className={`flex h-full items-start gap-3 rounded-md border p-3 transition-colors hover:bg-accent/40 ${item.tone === "warning" ? "border-warning/40 bg-warning/5" : item.tone === "good" ? "border-green-500/30 bg-green-500/5" : "bg-card/50"}`}>
                <Icon className={`mt-0.5 h-4 w-4 flex-shrink-0 ${item.tone === "warning" ? "text-warning" : item.tone === "good" ? "text-green-500" : "text-primary"}`} />
                <div className="min-w-0 flex-1"><p className="text-sm font-medium leading-tight">{item.title}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>{item.meta && <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">{item.meta}</p>}{item.actionLabel && <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary">{item.actionLabel}<ExternalLink className="h-3 w-3" /></p>}</div>
                {item.tone === "warning" && <AlertTriangle className="h-3.5 w-3.5 text-warning" />}
              </div>;
              return item.href ? <Link key={item.id} to={item.href}>{row}</Link> : <div key={item.id}>{row}</div>;
            })}
          </div>
        )}
        {items.length > 4 && <Button type="button" variant="ghost" className="mt-2 w-full" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? "Show fewer updates" : `Show ${items.length - 4} more updates`}</Button>}
        {items.length > 0 && <div className="mt-3 flex flex-wrap justify-end gap-2"><Button asChild size="sm" variant="outline"><Link to="/world-pulse">World Pulse</Link></Button><Button asChild size="sm" variant="outline"><Link to="/inbox">Open inbox</Link></Button></div>}
      </CardContent>
    </Card>
  );
}
