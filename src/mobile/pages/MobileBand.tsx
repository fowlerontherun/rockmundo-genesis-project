import { useState } from "react";
import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { ArrowLeft, Award, CalendarClock, CalendarDays, Music2, RefreshCw, Ticket } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { ticketForecastProgress, upcomingCompanionGigs, type CompanionGig } from "../band/mobileBandSnapshot";
import { useMobileBandSnapshot } from "../band/useMobileBandSnapshot";

const number = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, value).toLocaleString("en-GB") : "—";

function gigTime(gig: CompanionGig) {
  const date = new Date(gig.scheduled_date);
  const timezone = gig.venues?.cities?.timezone ?? undefined;
  try {
    return {
      label: new Intl.DateTimeFormat("en-GB", {
        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
        timeZone: timezone, timeZoneName: "short",
      }).format(date),
      source: timezone ? "Venue local time" : "Device time",
    };
  } catch {
    return { label: date.toLocaleString(), source: "Device time" };
  }
}

export default function MobileBand() {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<"gigs" | "results" | null>(null);
  const { profileId, isProfileLoading, profileError, bands, selectedBand, setPreferredBandId, membership, gigs, outcomes, refresh } = useMobileBandSnapshot();
  const upcoming = upcomingCompanionGigs(gigs.data ?? [], new Date()).slice(0, 8);

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Band & gigs" description="Your shows and band progress, without desktop management controls." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh band snapshot" disabled={!profileId || membership.isFetching || gigs.isFetching || outcomes.isFetching} onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : profileError ?
      <MobileErrorState message="Your active character could not be loaded. Try again from the mobile home screen." /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character in the desktop game to see their band and gigs here." /></MobileSectionCard> : membership.isLoading ? <SkeletonCard /> : membership.isError ?
      <MobileErrorState message="Your band memberships could not be loaded. Try again before assuming you have no band." onRetry={() => void membership.refetch()} /> : !selectedBand ?
      <MobileSectionCard title="No active band membership"><EmptyState title="No band to show" message="Join or create a band in the desktop game, then return here to follow its gigs." /></MobileSectionCard> : <>
      <MobileSectionCard title="Your band" subtitle="A quick snapshot for the current character's membership.">
        {bands.length > 1 && <label className="block space-y-1 text-xs font-medium">Choose band
          <select className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" aria-label="Choose band" value={selectedBand.id} onChange={(event) => setPreferredBandId(event.target.value)}>
            {bands.map((band) => <option key={band.id} value={band.id}>{band.name}</option>)}
          </select>
        </label>}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2"><Music2 className="h-5 w-5 shrink-0 text-primary" /><p className="truncate text-lg font-semibold">{selectedBand.name}</p></div>
          <MobileStatusBadge tone={selectedBand.status === "active" ? "success" : "neutral"}>{selectedBand.status.replaceAll("_", " ")}</MobileStatusBadge>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {([{ label: "Fans", value: selectedBand.total_fans }, { label: "Fame", value: selectedBand.fame }, { label: "Shows played", value: selectedBand.performance_count }] as const).map((stat) =>
            <div key={stat.label} className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-lg font-bold tabular-nums">{number(stat.value)}</p><p className="text-[11px] text-muted-foreground">{stat.label}</p></div>)}
        </div>
      </MobileSectionCard>

      <section aria-label="Live performance summary" className="grid grid-cols-2 gap-2">
        <OverviewPanel title="Upcoming gigs" icon={CalendarDays} value={gigs.isError ? "Unavailable" : gigs.isLoading ? "Loading…" : upcoming.length} description="Recent bookings shown here" onClick={() => setExpanded(value => value === "gigs" ? null : "gigs")} />
        <OverviewPanel title="Recent results" icon={Award} value={outcomes.isError ? "Unavailable" : outcomes.isLoading ? "Loading…" : (outcomes.data ?? []).length} description="Recorded outcomes shown here" onClick={() => setExpanded(value => value === "results" ? null : "results")} />
        <OverviewPanel title="Gig day" icon={CalendarClock} to="/mobile/gig-day" description="Next show preparation" />
        <OverviewPanel title="Festivals" icon={Music2} to="/mobile/festivals" description="Festival appearances" />
      </section>
      <details open={expanded === "gigs"} onToggle={event => { if (event.currentTarget.open) setExpanded("gigs"); else setExpanded(current => current === "gigs" ? null : current); }} className="rounded-xl border bg-card p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-semibold">Upcoming booked gigs</summary>
      <MobileSectionCard title="Upcoming booked gigs" subtitle="Recorded bookings and ticket sales. Forecasts are estimates, not sell-out figures.">
        {gigs.isLoading ? <SkeletonCard /> : gigs.isError ?
          <MobileErrorState message="Gig bookings could not be refreshed." onRetry={() => void gigs.refetch()} /> : !upcoming.length ?
          <EmptyState title="No upcoming booked gigs" message="New club and tour dates will appear here. Check Festivals separately for your festival sets." /> :
          <div className="space-y-3">{upcoming.map((gig) => {
            const sales = ticketForecastProgress(gig);
            const time = gigTime(gig);
            return <div key={gig.id} className="space-y-2 rounded-xl border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="font-semibold">{gig.venues?.name ?? "Venue to be confirmed"}</p>
                  <p className="text-xs text-muted-foreground">{time.label} · {time.source}</p>
                  {gig.venues?.cities?.name && <p className="text-xs text-muted-foreground">{gig.venues.cities.name}</p>}</div>
                <MobileStatusBadge tone={gig.status === "in_progress" ? "info" : "neutral"}>{gig.status?.replaceAll("_", " ") ?? "scheduled"}</MobileStatusBadge>
              </div>
              <div className="flex items-center gap-1.5 text-sm"><Ticket className="h-4 w-4 text-primary" />
                <span>{sales.sold === null ? "Ticket sales not reported" : `${number(sales.sold)} tickets sold`}</span></div>
              {sales.forecast !== null && sales.sold !== null && <>
                <Progress value={sales.percent ?? 0} aria-label="Tickets sold as a percentage of predicted ticket sales" className="h-2" />
                <p className="text-xs text-muted-foreground">{sales.forecastReached ? "Sales have reached the forecast" : `${sales.percent}% of predicted ${number(sales.forecast)} ticket sales`}</p>
              </>}
              {gig.venues?.capacity != null && gig.venues.capacity > 0 && <p className="text-xs text-muted-foreground">Venue size: {number(gig.venues.capacity)} (physical capacity)</p>}
            </div>;
          })}</div>}
      </MobileSectionCard>
      </details>

      <details open={expanded === "results"} onToggle={event => { if (event.currentTarget.open) setExpanded("results"); else setExpanded(current => current === "results" ? null : current); }} className="rounded-xl border bg-card p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-semibold">Recent gig results</summary>
      <MobileSectionCard title="Recent gig results" subtitle="Recorded performances and band growth, without financial or booking actions.">
        {outcomes.isLoading ? <SkeletonCard /> : outcomes.isError ?
          <MobileErrorState message="Recent gig results could not be loaded." onRetry={() => void outcomes.refetch()} /> : !(outcomes.data?.length) ?
          <EmptyState title="No recorded gig outcomes" message="Completed performances will appear once their results are finalised." /> :
          <div className="space-y-2">{outcomes.data.map((result) => <div key={result.id} className="flex items-start gap-3 rounded-xl border p-3">
            <Award className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1"><p className="font-semibold">{result.venue_name ?? "Gig performance"}</p>
              <p className="text-xs text-muted-foreground">{new Date(result.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
              <p className="mt-1 text-sm">{result.performance_grade ? `Grade ${result.performance_grade} · ` : ""}{result.actual_attendance !== null ? `${number(result.actual_attendance)} attended` : "Attendance not recorded"}</p>
              {result.fame_gained !== null && <p className="text-xs text-muted-foreground">{result.fame_gained >= 0 ? "+" : ""}{result.fame_gained.toLocaleString("en-GB")} band fame</p>}
            </div>
          </div>)}</div>}
      </MobileSectionCard>
      </details>
    </>}
    <Button variant="outline" className="min-h-11 w-full" onClick={() => navigate("/mobile/gig-day")}><CalendarClock className="mr-2 h-4 w-4" />Open gig-day briefing</Button>
    <Button variant="outline" className="min-h-11 w-full" onClick={() => navigate("/mobile/festivals")}><CalendarDays className="mr-2 h-4 w-4" />See festival appearances</Button>
    <p className="px-2 text-xs text-muted-foreground">For gig booking, cancellation, ticket pricing and band finances, use the full desktop game.</p>
  </MobilePageShell>;
}
