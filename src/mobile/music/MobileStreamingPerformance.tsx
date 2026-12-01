import { useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MobileErrorState, MobileLoadingSkeleton, MobileSectionCard } from "../components/MobilePrimitives";
import { useMobileStreamingPerformance } from "./useMobileStreamingPerformance";

function PerformanceDetails({ profileId, bandIds }: { profileId: string; bandIds: string[] }) {
  const { streams, charts } = useMobileStreamingPerformance(profileId, bandIds);
  return <div className="mt-3 space-y-4">
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Headphones className="h-4 w-4 text-primary" />Recorded streams</h3>
      {streams.isLoading ? <MobileLoadingSkeleton cards={1} /> : streams.isError || !streams.data ?
        <MobileErrorState message="Complete streaming totals could not be loaded." onRetry={() => void streams.refetch()} /> :
        <div className="space-y-2">
          <div className="rounded-xl border bg-primary/5 p-4">
            <p className="text-2xl font-bold tabular-nums">{streams.data.totalStreams.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">Lifetime recorded distribution streams · {streams.data.trackCount} tracks</p>
          </div>
          {streams.data.topTracks.length === 0 ? <p className="text-sm text-muted-foreground">No band distribution records yet.</p> : <>
            <h4 className="text-xs font-semibold">Most streamed tracks</h4>
            {streams.data.topTracks.map((track) => <div key={track.songId} className="flex items-start justify-between gap-3 rounded-xl border p-3 text-sm">
              <span className="min-w-0 break-words">{track.title}</span><span className="shrink-0 font-semibold tabular-nums">{track.streams.toLocaleString()}</span>
            </div>)}
          </>}
        </div>}
    </div>
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><BarChart3 className="h-4 w-4 text-primary" />Recent recorded chart entries</h3>
      {charts.isLoading ? <MobileLoadingSkeleton cards={1} /> : charts.isError ?
        <MobileErrorState message="Chart records could not be loaded." onRetry={() => void charts.refetch()} /> :
        !charts.data?.length ? <p className="text-sm text-muted-foreground">No recorded song chart entries for your current bands.</p> :
        charts.data.map((entry) => <div key={entry.id} className="flex items-start gap-3 rounded-xl border p-3">
          <span className="rounded-lg bg-primary/10 px-2 py-1 text-lg font-bold tabular-nums text-primary">#{entry.rank}</span>
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold">{entry.song?.title || "Unknown track"}</p>
            <p className="text-xs text-muted-foreground">{entry.chart_type.replaceAll("_", " ")} · {entry.country || "Region not recorded"}</p>
            <p className="text-xs text-muted-foreground">Chart dated {entry.chart_date.slice(0, 10)}</p>
          </div>
        </div>)}
      <p className="text-xs text-muted-foreground">Historical chart entries, not a guarantee of today's ranking. Album-only entries are not included.</p>
    </div>
    <Button variant="outline" className="min-h-11 w-full" disabled={streams.isFetching || charts.isFetching} onClick={() => void Promise.all([streams.refetch(), charts.refetch()])}>Refresh performance</Button>
  </div>;
}

export function MobileStreamingPerformance({ profileId, bandIds }: { profileId: string; bandIds: string[] }) {
  const [expanded, setExpanded] = useState(false);
  return <MobileSectionCard title="Streaming & charts" subtitle="Recorded performance across your character's current bands.">
    <Button variant="outline" className="min-h-11 w-full justify-between" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
      {expanded ? "Hide performance" : "View streaming & charts"}
      {expanded ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
    </Button>
    {expanded && <PerformanceDetails profileId={profileId} bandIds={bandIds} />}
  </MobileSectionCard>;
}
