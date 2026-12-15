import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar, CalendarDays, ChevronLeft, ChevronRight, Clock, ExternalLink, GraduationCap, Music, Package, Sparkles, Zap } from "lucide-react";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { DaySchedule } from "@/components/schedule/DaySchedule";
import { addDays, startOfWeek, format, isValid } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GigLocationWarning } from "@/components/notifications/GigLocationWarning";
import { HubLayout } from "@/components/hub/HubLayout";
import { scheduleHubNavigation } from "@/config/hubNavigation";
import { useScheduledActivities } from "@/hooks/useScheduledActivities";
import { PageEmptyState, PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { isCurrentScheduleActivity, scheduleStatusLabel } from "@/lib/schedulePresentation";
import { formatDurationMinutes, getDisplayDurationMinutes } from "@/utils/activityBookingTime";

const bookingOptions = [
  { label: "Education", description: "Book classes, reading, mentorship and skill study.", path: "/booking/education", icon: GraduationCap },
  { label: "Performance", description: "Start existing performance booking workflows.", path: "/booking/performance", icon: Zap },
  { label: "Work", description: "Schedule employment and work activity.", path: "/booking/work", icon: Package },
  { label: "Songwriting", description: "Reserve time for writing music.", path: "/booking/songwriting", icon: Sparkles },
  { label: "Practice", description: "Open the Music practice area.", path: "/music/practice", icon: Music },
];

function CurrentActivityPanel({ userId }: { userId?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const todayKey = format(new Date(now), "yyyy-MM-dd");
  const today = useMemo(() => new Date(`${todayKey}T12:00:00`), [todayKey]);
  const { data: activities = [], isLoading, error, refetch } = useScheduledActivities(today, userId);
  const current = activities.find((activity) => isCurrentScheduleActivity(activity, now));

  if (isLoading) return <PageLoadingState title="Loading current activity" description="Checking what is active right now..." />;
  if (error) return <PageErrorState title="Current activity unavailable" description="Schedule data could not be loaded." onRetry={() => void refetch()} />;
  if (!current) return <PageEmptyState title="No current activity" description="You are free right now. Review today or book your next activity." action={<Button asChild size="sm"><Link to="/schedule/book">Book activity</Link></Button>} />;

  const remainingMs = Math.max(0, new Date(current.scheduled_end).getTime() - now);
  const remainingMinutes = Math.ceil(remainingMs / 60000);
  const duration = formatDurationMinutes(getDisplayDurationMinutes(current));

  return (
    <Card>
      <CardHeader className="gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base"><Clock className="h-4 w-4 text-primary" />Current activity</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">Your current booked activity and its scheduled end time.</p>
        </div>
        <Badge variant="secondary">{scheduleStatusLabel(current, now)}</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{current.title || "Scheduled activity"}</h2>
          <p className="text-sm text-muted-foreground">{format(new Date(current.scheduled_start), "h:mm a")}–{format(new Date(current.scheduled_end), "h:mm a")}{duration ? ` · ${duration}` : ""}</p>
          {current.location && <p className="text-sm text-muted-foreground">Location: {current.location}</p>}
          <p className="text-sm font-medium">{remainingMinutes} min remaining</p>
        </div>
        <Button asChild size="sm" variant="outline"><Link to="/schedule/today">View in today <ExternalLink className="ml-1 h-3 w-3" /></Link></Button>
      </CardContent>
    </Card>
  );
}

function BookingLauncher() {
  return (
    <Card>
      <CardHeader><CardTitle>Book activity</CardTitle></CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {bookingOptions.map((option) => {
          const Icon = option.icon;
          return <Button key={option.path} asChild variant="outline" className="h-auto min-w-0 justify-start whitespace-normal p-4 text-left"><Link to={option.path}><Icon className="mr-3 h-4 w-4 shrink-0" /><span><span className="block font-medium">{option.label}</span><span className="block text-xs font-normal text-muted-foreground">{option.description}</span></span></Link></Button>;
        })}
      </CardContent>
    </Card>
  );
}

function parseScheduleDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date();
  const date = new Date(`${value}T12:00:00`);
  return isValid(date) && format(date, "yyyy-MM-dd") === value ? date : new Date();
}

const Schedule = () => {
  const { userId } = useActiveProfile();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const initialDate = params.get("date");
  const creatingGigPoster = params.get("shareCreate") === "gig";
  const [currentDate, setCurrentDate] = useState(() => parseScheduleDate(initialDate));
  useEffect(() => { if (initialDate) setCurrentDate(parseScheduleDate(initialDate)); }, [initialDate]);
  const path = location.pathname;
  const viewMode: "day" | "week" = path.includes("/week") || path.includes("/calendar") ? "week" : "day";
  const isBook = path.includes("/book");
  const isCurrent = path.includes("/current");
  const isHistory = path.includes("/history");
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <HubLayout title="Schedule" description="Plan your day, check booked activities and review past results." icon={Calendar} overviewPath="/schedule" navigation={scheduleHubNavigation} actions={[{ label: "Book activity", path: "/schedule/book", variant: "default" }]}>
      <GigLocationWarning />
      {creatingGigPoster && <Card className="border-primary/30 bg-primary/5"><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4 text-primary" />Choose a gig for your poster</CardTitle></CardHeader><CardContent><p className="text-sm text-muted-foreground">Open a scheduled gig below, then choose <strong>Share poster</strong>. RockMundo will fill in its venue, date, ticket price and current ticket demand.</p><Button variant="outline" size="sm" asChild className="mt-3"><Link to="/gigs/advanced/upcoming?shareCreate=gig">Choose a gig poster</Link></Button></CardContent></Card>}
      {isBook ? <BookingLauncher /> : isCurrent ? <CurrentActivityPanel userId={userId ?? undefined} /> : isHistory ? (
        <><div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" onClick={() => setCurrentDate(addDays(currentDate, -1))}>Previous day</Button><Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>Today</Button><Button variant="outline" size="sm" onClick={() => setCurrentDate(addDays(currentDate, 1))}>Next day</Button></div><p role="status" className="text-sm font-medium">{format(currentDate, "EEEE, d MMMM yyyy")}</p><DaySchedule historyOnly date={currentDate} userId={userId ?? undefined} /></>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 md:gap-4">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" aria-label={viewMode === "day" ? "Previous day" : "Previous week"} onClick={() => setCurrentDate(addDays(currentDate, viewMode === 'day' ? -1 : -7))}><ChevronLeft className="h-3 w-3 md:h-4 md:w-4" /></Button>
              <Button size="sm" variant="outline" onClick={() => setCurrentDate(new Date())}><span className="text-xs md:text-sm">Go to today</span></Button>
              <Button size="sm" variant="outline" aria-label={viewMode === "day" ? "Next day" : "Next week"} onClick={() => setCurrentDate(addDays(currentDate, viewMode === 'day' ? 1 : 7))}><ChevronRight className="h-3 w-3 md:h-4 md:w-4" /></Button>
            </div>
            <div className="flex gap-2">
              <Button asChild size="sm" variant={viewMode === 'day' ? 'default' : 'outline'}><Link to="/schedule/today"><Calendar className="h-3 w-3 md:mr-1" /><span className="inline">Day</span></Link></Button>
              <Button asChild size="sm" variant={viewMode === 'week' ? 'default' : 'outline'}><Link to="/schedule/week"><CalendarDays className="h-3 w-3 md:mr-1" /><span className="inline">Week</span></Link></Button>
            </div>
          </div>
          <p role="status" className="text-sm font-medium">{viewMode === "day" ? format(currentDate, "EEEE, d MMMM yyyy") : `${format(weekStart, "d MMM yyyy")} – ${format(weekDays[6], "d MMM yyyy")}`}</p>
          {viewMode === 'day' ? <DaySchedule date={currentDate} userId={userId ?? undefined} /> : (
            <Tabs value={format(currentDate, 'yyyy-MM-dd')} onValueChange={(value) => setCurrentDate(parseScheduleDate(value))} className="w-full"><TabsList aria-label="Days of selected week" className="grid h-auto w-full grid-cols-7 gap-0.5">{weekDays.map(day => <TabsTrigger key={day.toISOString()} value={format(day, 'yyyy-MM-dd')} aria-label={format(day, "EEEE, d MMMM yyyy")} className="flex min-w-0 flex-col px-0.5 py-1.5 md:py-2"><span className="text-xs">{format(day, 'EEE')}</span><span className="text-base font-bold md:text-lg">{format(day, 'd')}</span></TabsTrigger>)}</TabsList>{weekDays.map(day => <TabsContent key={day.toISOString()} value={format(day, 'yyyy-MM-dd')}><DaySchedule date={day} userId={userId ?? undefined} /></TabsContent>)}</Tabs>
          )}
        </>
      )}
    </HubLayout>
  );
};

export default Schedule;
