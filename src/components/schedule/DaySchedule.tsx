import { useEffect, useState } from "react";
import { filterScheduleActivities, scheduleStatusLabel, type ScheduleViewFilter } from "@/lib/schedulePresentation";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  CalendarDays, History, Zap, Clock, ExternalLink, Music, Guitar, Headphones, Briefcase, GraduationCap,
  BookOpen, Users, Video, Heart, MapPin, Target, Mic, Star, Clapperboard, Trophy
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FESTIVAL_APPEARANCE_HIGHLIGHT, formatFestivalInstant } from "@/features/festivals/appearances/bandFestivalAppearances";
import { useScheduledActivities, type ActivityType, type ScheduledActivity } from "@/hooks/useScheduledActivities";
import { PageEmptyState, PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { formatDurationMinutes, getDisplayDurationMinutes } from "@/utils/activityBookingTime";

interface DayScheduleProps {
  date: Date;
  userId?: string;
  historyOnly?: boolean;
}

const ACTIVITY_ICONS: Record<ActivityType, typeof Music> = {
  songwriting: Music,
  gig: Guitar,
  dj_set: Headphones,
  rehearsal: Users,
  busking: Music,
  recording: Headphones,
  travel: MapPin,
  work: Briefcase,
  university: GraduationCap,
  reading: BookOpen,
  mentorship: Users,
  youtube_video: Video,
  health: Heart,
  skill_practice: Target,
  open_mic: Mic,
  pr_appearance: Star,
  film_production: Clapperboard,
  festival_attendance: Music,
  festival_performance: Guitar,
  release_manufacturing: Headphones,
  release_promo: Star,
  teaching: GraduationCap,
  jam_session: Users,
  major_event: Trophy,
  other: Clock,
};

const ACTIVITY_COLORS: Record<ActivityType, string> = {
  songwriting: "bg-purple-500/10 border-purple-500/30 text-purple-700 dark:text-purple-300",
  gig: "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300",
  dj_set: "bg-fuchsia-500/10 border-fuchsia-500/30 text-fuchsia-700 dark:text-fuchsia-300",
  rehearsal: "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300",
  busking: "bg-orange-500/10 border-orange-500/30 text-orange-700 dark:text-orange-300",
  recording: "bg-pink-500/10 border-pink-500/30 text-pink-700 dark:text-pink-300",
  travel: "bg-cyan-500/10 border-cyan-500/30 text-cyan-700 dark:text-cyan-300",
  work: "bg-gray-500/10 border-gray-500/30 text-gray-700 dark:text-gray-300",
  university: "bg-indigo-500/10 border-indigo-500/30 text-indigo-700 dark:text-indigo-300",
  reading: "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300",
  mentorship: "bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-300",
  youtube_video: "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300",
  health: "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
  skill_practice: "bg-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-300",
  open_mic: "bg-violet-500/10 border-violet-500/30 text-violet-700 dark:text-violet-300",
  pr_appearance: "bg-fuchsia-500/10 border-fuchsia-500/30 text-fuchsia-700 dark:text-fuchsia-300",
  film_production: "bg-teal-500/10 border-teal-500/30 text-teal-700 dark:text-teal-300",
  festival_attendance: "bg-lime-500/10 border-lime-500/30 text-lime-700 dark:text-lime-300",
  festival_performance: FESTIVAL_APPEARANCE_HIGHLIGHT,
  release_manufacturing: "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300",
  release_promo: "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300",
  teaching: "bg-indigo-500/10 border-indigo-500/30 text-indigo-700 dark:text-indigo-300",
  jam_session: "bg-violet-500/10 border-violet-500/30 text-violet-700 dark:text-violet-300",
  major_event: "bg-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-300",
  other: "bg-slate-500/10 border-slate-500/30 text-slate-700 dark:text-slate-300",
};

const TYPE_LABELS: Record<ActivityType, string> = {
  songwriting: "Songwriting", gig: "Gig", dj_set: "DJ set", rehearsal: "Rehearsal", busking: "Busking", recording: "Recording",
  travel: "Travel", work: "Work", university: "Education", reading: "Reading", mentorship: "Mentorship",
  youtube_video: "Video", health: "Health", skill_practice: "Practice", open_mic: "Open mic",
  pr_appearance: "PR", film_production: "Film", festival_attendance: "Festival", festival_performance: "Festival gig",
  release_manufacturing: "Release", release_promo: "Promotion", teaching: "Teaching", jam_session: "Jam session", major_event: "Major event", other: "Other",
};

function getDetailHref(activity: ScheduledActivity) {
  if (activity.activity_type === "dj_set") {
    const clubId = activity.metadata?.dj_club_id;
    return typeof clubId === "string" && /^[a-f0-9-]{36}$/i.test(clubId)
      ? `/nightclub/${clubId}` : null;
  }
  if (activity.activity_type === "festival_performance") {
    const target = activity.metadata?.detail_href;
    return typeof target === "string" && target.startsWith("/world/festivals/")
      ? target : "/festival-opportunities";
  }
  if (activity.linked_gig_id) return `/gigs/perform/${activity.linked_gig_id}`;
  if (activity.linked_rehearsal_id) return "/rehearsals";
  if (activity.linked_recording_id) return "/recording-studio";
  if (activity.activity_type === "travel") {
    return activity.metadata?.tour_leg_id || activity.metadata?.tour_travel_leg_id || activity.metadata?.tour_travel_leg
      ? "/tour-manager" : "/travel";
  }
  if (activity.activity_type === "songwriting") return "/songwriting";
  if (activity.activity_type === "release_manufacturing") return "/release-manager";
  if (activity.activity_type === "jam_session") return "/jam-sessions";
  if (activity.activity_type === "health") return "/wellness";
  if (activity.activity_type === "work") return "/employment";
  if (activity.activity_type === "major_event") return "/major-events";
  if (activity.activity_type === "university" || activity.activity_type === "teaching" ||
      activity.activity_type === "reading" || activity.activity_type === "mentorship" ||
      activity.activity_type === "youtube_video") return "/education";
  if (activity.activity_type === "skill_practice") return "/skills";
  return null;
}

function formatDuration(activity: ScheduledActivity) {
  return formatDurationMinutes(getDisplayDurationMinutes(activity));
}

export function DaySchedule({ date, userId, historyOnly = false }: DayScheduleProps) {
  const { data: activities = [], isLoading, error, refetch } = useScheduledActivities(date, userId);

  const [filter, setFilter] = useState<ScheduleViewFilter>("all");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const views = [
    { id: "all", label: "All", description: "All activities", icon: CalendarDays },
    { id: "upcoming", label: "Upcoming", description: "Still to start", icon: Clock },
    { id: "current", label: "Current", description: "Active now", icon: Zap },
    { id: "history", label: "History", description: "Completed or ended", icon: History },
  ] as const;
  const visible = filterScheduleActivities(activities, historyOnly ? "history" : filter, now);

  return (
    <Card>
      <CardHeader className="pb-2 md:pb-3">
        <CardTitle className="text-sm md:text-lg">{format(date, 'EEEE, MMMM d, yyyy')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 p-3 md:p-6">
        {!historyOnly && !isLoading && !error && (
          <div role="group" aria-label="Filter activities" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {views.map(view => {
              const Icon = view.icon;
              const selected = filter === view.id;
              const count = filterScheduleActivities(activities, view.id, now).length;
              return (
                <Button key={view.id} type="button" variant={selected ? "secondary" : "outline"}
                  aria-pressed={selected} onClick={() => setFilter(view.id)}
                  aria-label={view.label + ": " + count + (count === 1 ? " activity" : " activities")}
                  className={cn("h-auto min-h-24 min-w-0 flex-col items-start justify-start gap-1 whitespace-normal p-3 text-left", selected && "border-primary ring-1 ring-primary")}>
                  <span className="flex items-center gap-2 text-xs font-medium sm:text-sm"><Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{view.label}</span>
                  <span className="text-xl font-semibold tabular-nums">{count}</span>
                  <span className="text-xs font-normal text-muted-foreground">{view.description}</span>
                </Button>
              );
            })}
          </div>
        )}
        {!isLoading && !error && (
          <p role="status" className="text-xs text-muted-foreground">
            Showing {visible.length} {visible.length === 1 ? "activity" : "activities"}
            {historyOnly ? " in history" : " · " + views.find(view => view.id === filter)?.label}
          </p>
        )}
        {isLoading ? (
          <PageLoadingState title="Loading schedule" description="Checking your booked activities..." />
        ) : error ? (
          <PageErrorState title="Schedule could not be loaded" description="Your booked activities are temporarily unavailable." onRetry={() => void refetch()} />
        ) : visible.length === 0 ? (
          <PageEmptyState title="No matching activities" description="Try another activity filter or date." action={!historyOnly && <Button asChild size="sm" variant="outline"><Link to="/schedule/book">Book activity</Link></Button>} />
        ) : (
          <div className="space-y-2">
            {visible.map((activity) => {
              const Icon = ACTIVITY_ICONS[activity.activity_type] ?? Clock;
              const href = getDetailHref(activity);
              const isFestival = activity.activity_type === "festival_performance";
              const duration = activity.metadata?.date_only ? "" : formatDuration(activity);
              return (
                <div key={activity.id} className={cn("rounded-lg border p-3", ACTIVITY_COLORS[activity.activity_type])}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 gap-3">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="break-words text-sm font-semibold md:text-base">{activity.title}</h3>
                          <Badge variant="outline" className={cn("bg-background/50 text-xs", isFestival && "border-fuchsia-400/60 bg-fuchsia-500/20 font-semibold text-fuchsia-700 dark:text-fuchsia-200")}>
                            {isFestival ? "✦ FESTIVAL" : TYPE_LABELS[activity.activity_type] ?? activity.activity_type}
                          </Badge>
                          {activity.status && <Badge variant="secondary" className="text-xs capitalize">{scheduleStatusLabel(activity, now)}</Badge>}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {activity.metadata?.date_only ? (
                            <span className="font-medium text-fuchsia-700 dark:text-fuchsia-200">
                              <Clock className="mr-1 inline h-3 w-3" />Set time TBA
                            </span>
                          ) : (
                            <>
                              <span><Clock className="mr-1 inline h-3 w-3" />
                                {isFestival ? formatFestivalInstant(activity.scheduled_start, activity.metadata?.festival_timezone ?? null) : format(new Date(activity.scheduled_start), 'h:mm a')}
                              </span>
                              {activity.scheduled_end && <span>Ends {isFestival ? formatFestivalInstant(activity.scheduled_end, activity.metadata?.festival_timezone ?? null) : format(new Date(activity.scheduled_end), 'h:mm a')}{duration ? ` · ${duration}` : ''}</span>}
                            </>
                          )}
                          {activity.location && <span><MapPin className="mr-1 inline h-3 w-3" />{activity.location}</span>}
                        </div>
                        {activity.description && <p className="text-xs text-muted-foreground">{activity.description}</p>}
                      </div>
                    </div>
                    {href && (
                      <Button asChild size="sm" variant="outline" className="shrink-0 bg-background/50">
                        <Link to={href} aria-label={`Open details for ${activity.title}`}>
                          Details <ExternalLink className="ml-1 h-3 w-3" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
