import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Award, CalendarDays, ChevronDown, ChevronUp, Guitar, Music2, Sparkles, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MobileErrorState, MobileLoadingSkeleton, MobileSectionCard } from "../components/MobilePrimitives";
import { useWeeklyCareerSummary } from "./useWeeklyCareerSummary";

function WeeklySummaryDetails({ userId, profileId }: { userId: string; profileId: string }) {
  const navigate = useNavigate();
  const summary = useWeeklyCareerSummary(userId, profileId);
  if (summary.isLoading) return <MobileLoadingSkeleton cards={1} />;
  if (summary.isError || !summary.data) return <MobileErrorState message="Your weekly summary could not be loaded." onRetry={() => void summary.refetch()} />;
  const data = summary.data;
  const stats = [
    { label: "Recorded XP earned", value: data.xpEarned, icon: Sparkles },
    { label: "Skills awarded XP", value: data.skillsAwardedXp, icon: TrendingUp },
    { label: "Completed scheduled activities", value: data.completedActivities, icon: CalendarDays },
    { label: "Completed gig activities", value: data.completedGigActivities, icon: Guitar },
    { label: "Finished writing projects", value: data.writingCompleted, icon: Music2 },
    { label: "Achievements unlocked", value: data.achievementsUnlocked, icon: Award },
  ];
  const incomplete = stats.some((stat) => stat.value === null);
  const dateLabel = (value: string) => new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return <div className="space-y-3">
    <p className="text-xs text-muted-foreground">{dateLabel(data.start)} – {dateLabel(data.end)} · device time</p>
    {incomplete && <div role="status" className="rounded-xl border border-amber-500/30 p-3 text-xs text-muted-foreground">Some records are unavailable. Missing totals are shown as unavailable, not zero.</div>}
    <div className="grid grid-cols-2 gap-2">
      {stats.map(({ label, value, icon: Icon }) => <div key={label} className="min-w-0 rounded-xl border bg-muted/20 p-3">
        <Icon aria-hidden="true" className="mb-1 h-4 w-4 text-primary" />
        <p className="break-words text-xl font-bold tabular-nums">{value === null ? "Unavailable" : value.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>)}
    </div>
    <p className="text-xs text-muted-foreground">XP counts positive ledger entries, not balance changes. Skill awards do not imply level-ups. Gig and activity totals count completed schedule records; writing counts projects with recorded writing completion dates. These are recorded milestones, not a complete history of every game system.</p>
    <Button variant="outline" className="min-h-11 w-full" disabled={summary.isFetching} onClick={() => void summary.refetch()}>{summary.isFetching ? "Refreshing…" : "Refresh weekly summary"}</Button>
    <Button className="min-h-11 w-full" onClick={() => navigate("/mobile/education")}>Continue learning</Button>
  </div>;
}

export function MobileWeeklySummary({ userId, profileId }: { userId: string; profileId: string }) {
  const [expanded, setExpanded] = useState(false);
  return <MobileSectionCard title="Your last 7 days" subtitle="See the recorded milestones from your music career.">
    <Button variant="outline" className="min-h-11 w-full justify-between" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
      {expanded ? "Hide weekly summary" : "View weekly summary"}
      {expanded ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
    </Button>
    {expanded && <div className="mt-3"><WeeklySummaryDetails userId={userId} profileId={profileId} /></div>}
  </MobileSectionCard>;
}
