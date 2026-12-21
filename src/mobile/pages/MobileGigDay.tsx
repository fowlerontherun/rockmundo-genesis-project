import { uiV2Class } from "@/config/uiV2";
import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { gigDisplayStatus } from '@/utils/gigDisplayStatus';
import { useState } from "react";
import { useMobileVisibleClock } from "../hooks/useMobileForeground";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CalendarClock, Clock3, Guitar, ListMusic, MapPin, Navigation, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { upcomingCompanionGigs } from "../band/mobileBandSnapshot";
import { useMobileBandSnapshot } from "../band/useMobileBandSnapshot";
import { countdownToGig, gigCalendarReminder, venueLocalTime } from "../gigDay/gigDayHelpers";
import { useGigDayDetails } from "../gigDay/useGigDayDetails";

export default function MobileGigDay() {
  const navigate = useNavigate();
  const now = useMobileVisibleClock(60_000);
  const [expanded, setExpanded] = useState<"setlist" | "travel" | "prompts" | null>(null);
  const [preferredGigId, setPreferredGigId] = useState<string | null>(null);
  const { profileId, isProfileLoading, profileError, bands, selectedBand, setPreferredBandId, membership, gigs, refresh } = useMobileBandSnapshot();
  const upcoming = upcomingCompanionGigs(gigs.data ?? [], now).slice(0, 12);
  const gig = upcoming.find((show) => show.id === preferredGigId) ?? upcoming[0] ?? null;
  const displayStatus = gig ? gigDisplayStatus(gig, now.getTime()) : "scheduled";
  const details = useGigDayDetails(profileId, selectedBand?.id ?? null, gig);
  const start = gig ? venueLocalTime(gig.scheduled_date, gig.venues?.cities?.timezone) : null;

  const downloadReminder = () => {
    if (!gig || !selectedBand) return;
    const content = gigCalendarReminder(gig, selectedBand.name);
    const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `rockmundo-gig-${gig.id}.ics`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <MobilePageShell>
    <div className={uiV2Class ? "flex min-w-0 items-start gap-2" : "flex items-center gap-2"}>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Gig day" description="A quick show-day briefing. Booking and performance controls stay on desktop." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh gig day" disabled={!profileId || membership.isFetching || gigs.isFetching || details.setlist.isFetching || details.travel.isFetching} onClick={() => void Promise.all([
        refresh(), ...(gig?.setlist_id ? [details.setlist.refetch()] : []),
        ...(gig?.tour_id && gig.venues?.cities?.id ? [details.travel.refetch()] : []),
      ])}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : profileError ?
      <MobileErrorState message="Your active character could not be loaded. Try again." /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Choose a character in the desktop game to see gig-day details." /></MobileSectionCard> : membership.isLoading ? <SkeletonCard /> : membership.isError ?
      <MobileErrorState message="Band memberships could not be loaded." onRetry={() => void membership.refetch()} /> : !selectedBand ?
      <MobileSectionCard title="No band membership"><EmptyState title="No band to show" message="Join or create a band on desktop to see its show-day briefing." /></MobileSectionCard> : <>
      <MobileSectionCard title="Your show" subtitle="Only booked gigs for your active band are shown.">
        {bands.length > 1 && <label className="block space-y-1 text-xs font-medium">Band
          <select className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" aria-label="Choose band" value={selectedBand.id} onChange={(event) => { setPreferredBandId(event.target.value); setPreferredGigId(null); }}>
            {bands.map((band) => <option key={band.id} value={band.id}>{band.name}</option>)}
          </select>
        </label>}
        <div className="flex items-center gap-2 text-sm font-semibold"><Guitar className="h-4 w-4 text-primary" />{selectedBand.name}</div>
        {gigs.isLoading ? <SkeletonCard /> : gigs.isError ?
          <MobileErrorState message="Booked gigs could not be loaded." onRetry={() => void gigs.refetch()} /> : !gig ?
          <EmptyState title="No upcoming booked gig" message="Once a show is booked on desktop, your countdown and briefing will appear here. Festival appearances remain in Festivals." /> : <>
          {upcoming.length > 1 && <label className="block space-y-1 text-xs font-medium">Upcoming show
            <select className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" aria-label="Choose upcoming gig" value={gig.id} onChange={(event) => setPreferredGigId(event.target.value)}>
              {upcoming.map((show) => <option key={show.id} value={show.id}>{show.venues?.name ?? "Venue TBA"} · {venueLocalTime(show.scheduled_date, show.venues?.cities?.timezone).label}</option>)}
            </select>
          </label>}
          <div className="rounded-xl bg-primary/10 p-4 text-center" role="status" aria-label="Gig countdown">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Next performance</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{countdownToGig(gig, now)}</p>
            <p className="mt-1 text-sm font-semibold">{gig.venues?.name ?? "Venue to be confirmed"}</p>
            <MobileStatusBadge tone={displayStatus === "in_progress" ? "info" : "neutral"}>{displayStatus === "processing_outcome" ? "Processing results" : displayStatus.replaceAll("_", " ")}</MobileStatusBadge>
          </div>
          <div className="space-y-2 text-sm">
            <p className="flex items-start gap-2"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{start?.label}<span className="block text-xs text-muted-foreground">{start?.source}</span></span></p>
            <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{[gig.venues?.location, gig.venues?.cities?.name].filter(Boolean).join(" · ") || "Location details not yet recorded"}</span></p>
          </div>
          <Button className="min-h-11 w-full" variant="outline" onClick={downloadReminder}><CalendarClock className="mr-2 h-4 w-4" />Download calendar reminders</Button>
          <p className="text-xs text-muted-foreground">Imports a start-time reminder with alerts 24 hours and 1 hour before the gig. Calendar apps control whether alerts appear. No game changes are made.</p>
        </>}
      </MobileSectionCard>

      {gig && <>
        <section aria-label="Show preparation summary" className="space-y-2">
          <h2 className="text-sm font-semibold">Show preparation</h2>
          <p className="text-xs text-muted-foreground">Recorded checks only. These do not confirm overall readiness.</p>
          <div className="grid grid-cols-2 gap-2">
            <OverviewPanel title="Setlist" icon={ListMusic} value={!gig.setlist_id ? "Not assigned" : details.setlist.isError ? "Unavailable" : details.setlist.isLoading ? "Loading…" : !details.setlist.data ? "Unavailable" : `${details.setlist.data.songs.length} songs`} description="Assigned setlist preview" tone={!gig.setlist_id ? "attention" : "default"} onClick={() => setExpanded(value => value === "setlist" ? null : "setlist")} />
            <OverviewPanel title="Travel" icon={Navigation} value={!gig.tour_id ? "Check personal travel" : !gig.venues?.cities?.id ? "City unknown" : details.travel.isError ? "Unavailable" : details.travel.isLoading ? "Loading…" : details.travel.data ? "Tour leg recorded" : "No matching leg"} description="Not proof of personal arrival" onClick={() => setExpanded(value => value === "travel" ? null : "travel")} />
            <OverviewPanel title="Show-day checks" icon={Clock3} description="Preparation reminders" onClick={() => setExpanded(value => value === "prompts" ? null : "prompts")} />
            <OverviewPanel title="Calendar reminder" icon={CalendarClock} description="Download event alerts" onClick={downloadReminder} />
          </div>
        </section>
        <div role="group" aria-label="Preparation details" className="flex flex-wrap gap-2">
          {([{ id: "setlist", label: "Setlist" }, { id: "travel", label: "Travel" }, { id: "prompts", label: "Reminders" }] as const).map(item => <Button key={item.id} type="button" size="sm" className="min-h-11" variant={expanded === item.id ? "default" : "outline"} aria-pressed={expanded === item.id} onClick={() => setExpanded(value => value === item.id ? null : item.id)}>{item.label}</Button>)}
        </div>
        {expanded === "setlist" && <MobileSectionCard title="Setlist preview" subtitle="The setlist currently assigned to this specific gig. Changes are desktop-only.">
          {!gig.setlist_id ? <EmptyState title="No setlist assigned" message="Assign a setlist in the desktop gig manager before showtime." /> : details.setlist.isLoading ? <SkeletonCard /> : details.setlist.isError ?
            <MobileErrorState message="Assigned setlist could not be loaded." onRetry={() => void details.setlist.refetch()} /> : !details.setlist.data ?
            <EmptyState title="Setlist unavailable" message="The assigned setlist was not found for this band. Check it on desktop." /> : <>
              <div className="flex items-center gap-2 text-sm font-semibold"><ListMusic className="h-4 w-4 text-primary" />{details.setlist.data.name}</div>
              {!details.setlist.data.songs.length ? <p className="text-sm text-muted-foreground">No songs in this setlist yet.</p> :
                <ol className="space-y-1.5" aria-label="Assigned setlist songs">
                  {details.setlist.data.songs.map((item, index) => <li key={item.id} className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                    <span className="w-5 text-right tabular-nums text-muted-foreground">{index + 1}.</span>
                    <span className="min-w-0 flex-1 truncate">{item.songs?.title ?? "Song unavailable"}</span>
                    {item.is_encore && <MobileStatusBadge tone="info">Encore</MobileStatusBadge>}
                  </li>)}
                </ol>}
            </>}
        </MobileSectionCard>}

        {expanded === "travel" && <MobileSectionCard title="Travel check" subtitle="Only recorded tour travel arriving in this gig's city within the preceding 72 hours.">
          {!gig.tour_id ? <p className="text-sm text-muted-foreground">This is not linked to a tour. Check your personal travel arrangements on desktop.</p> : !gig.venues?.cities?.id ?
            <p className="text-sm text-muted-foreground">No venue city recorded, so tour travel cannot be matched to this show.</p> : details.travel.isLoading ? <SkeletonCard /> : details.travel.isError ?
            <MobileErrorState message="Tour travel could not be loaded." onRetry={() => void details.travel.refetch()} /> : !details.travel.data ?
            <p className="text-sm text-muted-foreground">No matching tour arrival recorded for this show. This does not confirm that travel is booked or unnecessary—check desktop travel planning.</p> :
            <div className="space-y-2 rounded-xl border p-3 text-sm">
              <div className="flex items-center gap-2 font-semibold"><Navigation className="h-4 w-4 text-primary" />{details.travel.data.from_city?.name ?? "Departure"} → {details.travel.data.to_city?.name ?? "Destination"}</div>
              <p>Mode: {details.travel.data.travel_mode?.replaceAll("_", " ") ?? "Not recorded"}</p>
              <p>Departs: {details.travel.data.departure_date ? venueLocalTime(details.travel.data.departure_date, gig.venues?.cities?.timezone).label : "Not recorded"}</p>
              <p>Arrives: {details.travel.data.arrival_date ? venueLocalTime(details.travel.data.arrival_date, gig.venues?.cities?.timezone).label : "Not recorded"}</p>
              <MobileStatusBadge tone={details.travel.data.status === "completed" ? "success" : "neutral"}>{details.travel.data.status?.replaceAll("_", " ") ?? "Status not recorded"}</MobileStatusBadge>
              <p className="text-xs text-muted-foreground">Times shown in the venue's timezone when available. This is a recorded tour leg, not a personal travel ticket.</p>
            </div>}
        </MobileSectionCard>}
        {expanded === "prompts" && <MobileSectionCard title="Show-day prompts" subtitle="On-screen checks, not push notifications.">
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>24 hours before: check your setlist and band readiness on desktop.</li>
            <li>Before travelling: check your confirmed travel and venue city.</li>
            <li>1 hour before: check the scheduled start time in venue local time.</li>
          </ul>
        </MobileSectionCard>}
      </>}
    </>}
    {uiV2Class && <Button asChild variant="outline" className="min-h-11 w-full whitespace-normal"><a href="/gigs?mobile=0&desktop=off">Open full gig management</a></Button>}
    <Button variant="outline" className="min-h-11 w-full" onClick={() => navigate("/mobile/band")}><Guitar className="mr-2 h-4 w-4" />Band & gigs overview</Button>
    <p className="px-2 text-xs text-muted-foreground">Gig booking, ticket prices, setlist edits, travel management and performance actions remain in the desktop game.</p>
  </MobilePageShell>;
}
