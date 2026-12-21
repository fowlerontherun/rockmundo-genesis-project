import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import {
  Award,
  BarChart3,
  Building2,
  CalendarClock,
  Loader2,
  MapPin,
  Mic,
  Music3,
  Star,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { HighlightsList } from "@/components/dashboard/HighlightsList";
import {
  fetchCareerOverview,
  type CareerOverview,
  type CareerGigHighlight,
} from "@/lib/api/career";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);

const formatRating = (value: number | null | undefined) => {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "—";
  }
  return value.toFixed(1);
};

const formatReputation = (value: number | null | undefined) => {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "—";
  }
  return value.toFixed(1);
};

const formatDateSafely = (value: string | null | undefined) => {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return format(date, "MMM d, yyyy");
};

const formatRelativeDate = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return formatDistanceToNowStrict(date, { addSuffix: true });
};

const toTitleCase = (value: string | null | undefined) => {
  if (!value) {
    return "—";
  }
  return value
    .split(/[_-]/)
    .filter(Boolean)
    .map(segment => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
};

const getTopSkillLabel = (overview: CareerOverview | null) => {
  const topSkill = overview?.skillSummary.topSkills[0];
  if (!topSkill) {
    return { label: "—", value: 0 };
  }
  return {
    label: toTitleCase(topSkill.key),
    value: topSkill.value,
  };
};

const getBestGigLabel = (gig: CareerGigHighlight | null) => {
  if (!gig) {
    return "Build a show streak to unlock highlights.";
  }
  return `${formatDateSafely(gig.date)} · ${gig.venueName ?? "Unknown venue"}`;
};

const CareerDashboardPage = () => {
  const { profileId } = useActiveProfile();
  const [overview, setOverview] = useState<CareerOverview | null>(null);
  const [loadedProfileId, setLoadedProfileId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        const activeProfileId = profileId;

        if (!activeProfileId) {
          throw new Error("No active character found.");
        }

        const data = await fetchCareerOverview(activeProfileId);
        if (active) {
          setOverview(data);
          setLoadedProfileId(activeProfileId);
        }
      } catch (err) {
        if (active) {
          console.error("Career overview failed", err);
          setError(err instanceof Error ? err.message : "Failed to load career overview.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      active = false;
    };
  }, [profileId]);

  const topSkill = useMemo(() => getTopSkillLabel(overview), [overview]);
  const lastGigRelative = useMemo(
    () => formatRelativeDate(overview?.gigSummary?.lastGigDate),
    [overview?.gigSummary?.lastGigDate]
  );

  const topVenues = useMemo(
    () => (overview?.gigSummary?.venuePerformances ?? []).slice(0, 3),
    [overview?.gigSummary?.venuePerformances]
  );
  const topPromoters = useMemo(
    () => (overview?.gigSummary?.promoterPerformances ?? []).slice(0, 3),
    [overview?.gigSummary?.promoterPerformances]
  );
  const recentGigs = useMemo(
    () => overview?.gigSummary?.recentGigs ?? [],
    [overview?.gigSummary?.recentGigs]
  );

  if (loading || (uiV2Class && !!profileId && loadedProfileId !== profileId && !error)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || (uiV2Class && (!profileId || loadedProfileId !== profileId || !overview))) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Alert variant="destructive">
          <AlertTitle>Unable to load career data</AlertTitle>
          <AlertDescription>{error || "Select an active character to load career data."}</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className={uiV2Class ? `${uiV2Class} min-w-0 space-y-3` : "space-y-8"}>
      {uiV2Class ? <CareerFinanceHeader scene="award" title="Career headquarters" description={overview?.band.name ? `Latest band membership: ${overview.band.name}. Performance history covers up to 200 loaded outcomes across band memberships.` : "Develop your skills, build a reputation and manage your music career."} metrics={[{label:"Loaded gig outcomes",value:overview?.gigSummary.totalGigs ?? "—"},{label:"Band fame",value:overview?.reputationSummary.bandFame ?? "—"},{label:"Band fans / week",value:overview?.band.weeklyFans ?? "—"}]} links={[{label:"Achievements",to:"/career/achievements"},{label:"Career history",to:"/career/history"}]} /> : <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Career Overview</h1>
        <p className="text-muted-foreground">
          {overview?.band.name
            ? `${overview.band.name}'s performance, skills, and reputation at a glance.`
            : "Join or create a band to start building your performance history."}
        </p>
      </header>}
      {uiV2Class && <nav aria-label="Career management" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[{label:"Employment",to:"/career/employment"},{label:"Awards",to:"/career/awards"},{label:"Sponsorships",to:"/sponsorships"},{label:"Offers",to:"/offers-dashboard"},{label:"Discography",to:"/career/discography"},{label:"Fame & fans",to:"/career/fame"},{label:"Charts",to:"/career/charts"},{label:"Finances",to:"/finances"}].map(item => <Link key={item.to} to={item.to} className="rounded-md border bg-card p-2 text-sm font-medium hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">{item.label} ›</Link>)}</nav>}

      <section aria-label="Career performance summary" className="space-y-3">
        <h2 className="text-lg font-semibold">Performance at a glance</h2>
        <OverviewGrid>
          <OverviewPanel title={uiV2Class ? "Recorded gig outcomes" : "Gigs completed"} value={overview?.gigSummary.totalGigs ?? "—"} description={lastGigRelative ? `Last show ${lastGigRelative}` : "Performance history"} icon={Trophy} to="/gigs?tab=history" />
          <OverviewPanel title="Average gig rating" value={formatRating(overview?.gigSummary.averageRating)} description={getBestGigLabel(overview?.gigSummary.bestGig ?? null)} icon={Star} to="/gigs?tab=history" />
          <OverviewPanel title={uiV2Class ? "Band financial history" : "Lifetime gig revenue"} value={uiV2Class ? "View treasury" : overview ? formatCurrency(overview.gigSummary.totalRevenue) : "—"} description={uiV2Class ? "Canonical finance records by currency; not personal cash" : overview ? `Net profit ${formatCurrency(overview.gigSummary.totalNetProfit)} · not personal cash` : "Ticketing and merchandise; not personal cash"} icon={BarChart3} to={uiV2Class ? "/finances?tab=bands" : "/band/finances"} />
          <OverviewPanel title="Band fame" value={overview?.reputationSummary.bandFame ?? "—"} description={[typeof overview?.band.weeklyFans === "number" ? `${overview.band.weeklyFans} fans/week` : null, typeof overview?.band.popularity === "number" ? `Popularity ${overview.band.popularity}` : null].filter(Boolean).join(" · ") || "Audience development"} icon={Award} to="/band/fame" />
          <OverviewPanel title="Top skill" value={topSkill.label} description={topSkill.label === "—" ? "No skill recorded" : `Level ${topSkill.value}`} icon={Music3} to="/skills" />
          <OverviewPanel title="Venue reputation" value={formatReputation(overview?.gigSummary.averageVenueReputation)} description="Quality of stages played" icon={Building2} to="/gigs?tab=history" />
          <OverviewPanel title="Promoter reputation" value={formatReputation(overview?.gigSummary.averagePromoterReputation)} description="Booking network" icon={Users} to="/gigs?tab=history" />
          <OverviewPanel title="Career highlight" value={formatRating(overview?.gigSummary.bestGig?.rating)} description={getBestGigLabel(overview?.gigSummary.bestGig ?? null)} icon={TrendingUp} to="/gigs?tab=history" />
        </OverviewGrid>
      </section>

      {uiV2Class && <section aria-label="Recent recorded performances" className="rm-game-panel rounded-lg border bg-card p-3"><h2 className="mb-2 font-semibold">Recent performances</h2>{recentGigs.length ? <div className="overflow-x-auto"><table className="w-full min-w-[360px] text-left text-xs"><thead className="text-muted-foreground"><tr><th scope="col" className="p-2">Date</th><th scope="col">Venue</th><th scope="col">Rating</th><th scope="col">Report</th></tr></thead><tbody className="divide-y">{recentGigs.map(gig => <tr key={gig.id}><td className="p-2">{formatDateSafely(gig.date)}</td><td className="break-words">{gig.venueName ?? "Unlisted venue"}</td><td>{formatRating(gig.rating)}</td><td><Link className="text-primary underline" to={`/gigs/perform/${gig.gigId}`}>View report</Link></td></tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">No recorded performances in the loaded history.</p>}</section>}
      <Separator />

      <details onToggle={event => setDetailsOpen(event.currentTarget.open)} className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-medium">Detailed career highlights and network</summary>{detailsOpen && <><section className="mt-4 grid gap-4 xl:grid-cols-3">
        <HighlightsList
          title="Signature Skills"
          description="Where your artistry currently shines the brightest."
          items={(overview?.skillSummary.topSkills ?? []).map(({ key, value }) => ({
            title: toTitleCase(key),
            value: value.toLocaleString(),
            description: "Training and practice invested",
            icon: <Mic className="h-4 w-4" />,
          }))}
          emptyMessage="Complete lessons, rehearsals, or gigs to grow your skill portfolio."
        />
        <HighlightsList
          title="Top Venues"
          description="Stages that consistently amplify your sound."
          items={topVenues.map(venue => ({
            title: venue.name,
            value: `${venue.shows} show${venue.shows === 1 ? "" : "s"}`,
            description: `Avg rating ${formatRating(venue.averageRating)} · Rep ${formatReputation(
              venue.averageReputation
            )}`,
            meta: uiV2Class ? undefined : `Revenue ${formatCurrency(venue.totalRevenue)}`,
            icon: <MapPin className="h-4 w-4" />,
          }))}
          emptyMessage="Land a gig to start building venue relationships."
        />
        <HighlightsList
          title="Recent Performances"
          description="A recap of the shows driving your reputation forward."
          items={recentGigs.map(gig => ({
            title: gig.venueName ?? "Unlisted venue",
            value: `Rating ${formatRating(gig.rating)}`,
            description: uiV2Class ? formatDateSafely(gig.date) : `${formatDateSafely(gig.date)} · ${formatCurrency(gig.revenue)}`,
            meta: gig.promoterName ? `Promoter ${gig.promoterName}` : undefined,
            icon: <CalendarClock className="h-4 w-4" />,
          }))}
          emptyMessage="Complete a gig to track how audiences respond."
        />
      </section>

      <section>
        <HighlightsList
          title="Promoter Network"
          description="Relationships influencing your booking opportunities."
          items={topPromoters.map(promoter => ({
            title: promoter.name,
            value: `${promoter.shows} booking${promoter.shows === 1 ? "" : "s"}`,
            description: `Avg reputation ${formatReputation(promoter.averageReputation)}`,
            icon: <Trophy className="h-4 w-4" />,
          }))}
          emptyMessage="Collaborate with promoters to grow your network."
        />
      </section></>}</details>
    </div>
  );
};

export default CareerDashboardPage;
