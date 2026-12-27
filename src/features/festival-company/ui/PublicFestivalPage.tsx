import { admissionsSoldOut } from "@/features/festivals/guidance/festivalGuidance";
import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useEffect, useMemo, useRef, useState } from "react";
import { attendanceForPublicFestival, wristbandForPublicFestival } from "../domain/festivalPublicIdentity";
import { Share2 } from "lucide-react";
import { ShareMomentSheet } from "@/features/shareable-moments/ShareMomentSheet";
import type { ShareMoment } from "@/features/shareable-moments/types";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCheckInToFestival,
  useLeaveFestivalEarly,
  useMyFestivalAttendance,
  useMyFestivalCheckInEligibility,
  useMyFestivalMemorabilia,
} from "../attendance/useFestivalAttendance";
import type { FestivalCheckInEligibility } from "../attendance/festivalAttendeeExtras";
import {
  useMyFestivalTickets,
  usePublicFestival,
  usePurchaseFestivalTickets,
} from "../application/useFestivalLaunch";
import { formatFestivalLaunchMoney } from "../domain/festivalLaunch";
import { getFestivalPublicEventPhase } from "./festivalEventPhase";
import { FestivalGrounds } from "./FestivalGrounds";
import { FestivalPublishedTimetable } from "./FestivalPublishedTimetable";
import { FestivalVisitorGuide } from "./FestivalVisitorGuide";
import { FestivalLineupPoster } from "./poster/FestivalLineupPoster";
import { referralAwareDestination } from "@/features/shareable-moments/referralDestination";
import { festivalRoutes } from "@/features/festivals/routes";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { isSafeSponsorLogoReference, SponsorIdentity } from "./SponsorIdentity";
import { FestivalBrandArtwork, FestivalLineupRibbon } from "./FestivalBrandArtwork";
import { canOfferFestivalCheckIn, canStartFestivalTicketPurchase } from "./publicFestivalEligibility";
import { auditFestivalSponsorSlots, canDisplayFestivalCheckInMessage, festivalVisitorEventLabel, festivalVisitorSalesLabel, formatFestivalEditionDate, formatFestivalEditionTime, hasIssuedFestivalAdmission, isMainFestivalSponsor, isPublishedFestivalPerformance, orderFestivalPublicSponsors } from "./festivalPublicDisplay";

const Countdown = ({ target }: { target: string }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const interval = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(interval); }, []);
  const remaining = Math.max(0, Date.parse(target) - now);
  if (!remaining) return <p className="font-semibold">Festival opening is scheduled now.</p>;
  const minutes = Math.floor(remaining / 60000);
  return (
    <p aria-label="Festival countdown" className="text-xl font-bold">
      {Math.floor(minutes / 1440)} days {Math.floor((minutes % 1440) / 60)} hours {minutes % 60} minutes
    </p>
  );
};

const checkInMessage = (eligibility: FestivalCheckInEligibility) => {
  if (eligibility.canCheckIn) {
    return `You are in ${eligibility.cityName || "the festival city"} and eligible to check in.`;
  }

  switch (eligibility.blockReason) {
    case "festival_not_started":
      return eligibility.startsOn
        ? `Check-in opens when the festival starts on ${new Date(`${eligibility.startsOn}T12:00:00`).toLocaleDateString("en-GB")}.`
        : "Festival check-in has not opened yet.";
    case "wrong_city":
      return `Travel to ${eligibility.cityName || "the festival city"} before checking in.`;
    case "character_traveling":
      return "Finish your current journey before checking in.";
    case "schedule_conflict":
      return "Your schedule conflicts with this festival check-in. Resolve the overlapping commitment before trying again.";
    case "ticket_invalid":
      return "Your admission ticket is no longer valid for check-in.";
    case "festival_cancelled":
      return "This festival has been cancelled, so check-in is unavailable.";
    case "festival_finished":
      return "This festival has finished and check-in is closed.";
    case "festival_dates_unavailable":
    case "festival_city_unavailable":
      return "Festival check-in information is not complete yet.";
    case "already_attending":
      return "You are already checked in to this festival.";
    case "attendance_closed":
      return "This festival attendance has already ended.";
    default:
      return "Festival check-in is not available yet.";
  }
};

const attendanceLabel = (status: string) => {
  switch (status) {
    case "attending":
      return "Checked in";
    case "left_early":
      return "Left festival";
    case "completed":
      return "Festival completed";
    default:
      return "You’re attending";
  }
};

const festivalTabs = ["overview", "grounds", "lineup", "timetable", "tickets", "information"] as const;
type FestivalTab = (typeof festivalTabs)[number];
const isFestivalTab = (value: string | null): value is FestivalTab =>
  festivalTabs.some((tab) => tab === value);

export default function PublicFestivalPage({ publicSlug }: { publicSlug?: string } = {}) {
  const { festivalCompanyIdentifier } = useParams();
  const { user } = useAuth();
  const { profileId } = useActiveProfile();
  const { data: festival, isLoading, isError, refetch: retryPublicFestival } = usePublicFestival(publicSlug ?? festivalCompanyIdentifier);
  // Present one admission state to the header, visitor guide and order form.
  // Product inventory can lag the edition total. Upgrades keep their own stock.
  const f = useMemo(() => {
    if (!festival) return festival;
    const sales = festival.ticketSales;
    const soldOut = admissionsSoldOut(festival);
    if (!sales || !sales.admissionTicketAllocation) return festival;
    return {
      ...festival, soldOut,
      ticketProducts: festival.ticketProducts.map(product => product.productClass === "admission"
        ? { ...product, availableQuantity: Math.min(product.availableQuantity, sales.admissionTicketsAvailable) }
        : product),
    };
  }, [festival]);
  const { data: attendance = [], isError: attendanceError, isPending: attendancePending, refetch: retryAttendance } = useMyFestivalAttendance(Boolean(user));
  const { data: checkInEligibility = [], isError: eligibilityError, isPending: eligibilityPending, refetch: retryEligibility } = useMyFestivalCheckInEligibility(Boolean(user));
  const { data: festivalMemorabilia = [], isError: memorabiliaError, isPending: memorabiliaPending, refetch: retryMemorabilia } = useMyFestivalMemorabilia(Boolean(user));
  const { data: ticketWallet = [], isError: walletError, isPending: walletPending, refetch: retryWallet } = useMyFestivalTickets(Boolean(user));
  const buy = usePurchaseFestivalTickets();
  const purchaseInFlight = useRef(false);
  const resetPurchase = buy.reset;
  const checkIn = useCheckInToFestival();
  const leaveEarly = useLeaveFestivalEarly();
  const [now, setNow] = useState(() => Date.now());
  const [searchParams, setSearchParams] = useSearchParams();
  const activeFestivalTab = isFestivalTab(searchParams.get("tab")) ? searchParams.get("tab")! : "overview";
  const setActiveFestivalTab = (tab: string, focusTab = false) => {
    if (!isFestivalTab(tab)) return;
    const next = new URLSearchParams(searchParams);
    if (tab === "overview") next.delete("tab");
    else next.set("tab", tab);
    setSearchParams(next, { replace: true });
    // Shortcuts can be activated far above the tab list. Move keyboard focus
    // to the selected tab so screen-reader and keyboard users stay oriented.
    if (focusTab) document.querySelector<HTMLElement>(`[data-festival-tab="${tab}"]`)?.focus();
  };
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 10_000); return () => window.clearInterval(timer); }, []);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [activePurchaseProductId, setActivePurchaseProductId] = useState<string | null>(null);
  const [shareMoment, setShareMoment] = useState<ShareMoment | null>(null);
  const [failedFestivalLogo, setFailedFestivalLogo] = useState<string | null>(null);
  useEffect(() => { purchaseInFlight.current = false; setQuantities({}); setActivePurchaseProductId(null); resetPurchase(); }, [festivalCompanyIdentifier, publicSlug, f?.id, f?.festivalLaunchId, user?.id, profileId, resetPurchase]);

  if (isLoading) return <main className="p-8" role="status">Loading Festival…</main>;
  if (isError) return <main className="space-y-3 p-8" role="alert">
    <p>Festival details could not be loaded.</p>
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="outline" onClick={() => void retryPublicFestival()}>Retry festival details</Button>
      <Button asChild variant="secondary"><Link to={festivalRoutes.publicDirectory()}>Browse other festivals</Link></Button>
    </div>
  </main>;
  if (!f) return <main className="space-y-3 p-8" role="status">
    <p>Festival not found.</p>
    <Button asChild variant="secondary"><Link to={festivalRoutes.publicDirectory()}>Browse other festivals</Link></Button>
  </main>;

  const eventPhase = getFestivalPublicEventPhase(f.startsAt, f.endsAt, now);
  const cancelled = f.launchStatus === "cancelled_before_event";
  const eventPhaseLabel = festivalVisitorEventLabel(eventPhase, f.launchStatus);
  const salesStatus = festivalVisitorSalesLabel(eventPhase, f.launchStatus, f.soldOut);
  const publishedSponsors = orderFestivalPublicSponsors(f.sponsors);
  const sponsorAudit = auditFestivalSponsorSlots(f.sponsors);
  // Audit the raw immutable projection before display-only deduplication.
  // Historical public projections can predate editor-side URL validation.
  // Never pass untrusted image protocols on to browsers or share rendering.
  const verifiedFestivalLogo = f.logoReference &&
    isSafeSponsorLogoReference(f.logoReference) ? f.logoReference : null;
  const verifiedFestivalArtwork = f.heroImageReference &&
    isSafeSponsorLogoReference(f.heroImageReference) ? f.heroImageReference : verifiedFestivalLogo;

  const myAttendance = attendanceError ? undefined : attendanceForPublicFestival(f, attendance);
  const myCheckInEligibility = myAttendance
    ? checkInEligibility.find((item) => item.attendanceId === myAttendance.id)
    : undefined;
  const festivalDataError = walletError || eligibilityError || attendanceError || memorabiliaError;
  const walletWaiting = Boolean(user && profileId && walletPending);
  const canCheckIn = !attendanceError && !attendancePending && !eligibilityPending && !walletWaiting && canOfferFestivalCheckIn(myCheckInEligibility, walletError, eligibilityError);
  const hasPurchasingCharacter = canStartFestivalTicketPurchase(Boolean(user), profileId);
  const myFestivalTickets = ticketWallet.filter((ticket) => ticket.festivalSlug === f.slug);
  const myWristband = memorabiliaError ? undefined : wristbandForPublicFestival(myAttendance, festivalMemorabilia);
  const hasAdmissionTicket = !walletError && !walletWaiting && hasIssuedFestivalAdmission(myFestivalTickets);
  const admissionOnSale = !!f.festivalLaunchId && !cancelled && eventPhase !== "dates_ended" &&
    f.launchStatus === "tickets_on_sale" && !f.soldOut &&
    f.ticketProducts.some((product) => product.productClass === "admission" &&
      product.saleStatus === "tickets_on_sale" && product.availableQuantity > 0);
  const featuredTab: FestivalTab = hasAdmissionTicket || admissionOnSale ? "tickets" : "lineup";
  const featuredAction = hasAdmissionTicket ? "View my festival tickets"
    : admissionOnSale ? "See tickets and prices" : "Explore the line-up";

  // The simplified timetable contains automatically generated provisional slots.
  // Only the authoritative confirmed lineup may be advertised publicly.
  const confirmedLineup = f.lineup ?? [];
  const publishedPerformances = confirmedLineup.filter(isPublishedFestivalPerformance);
  const upcomingPerformances = publishedPerformances
    .filter((entry) => entry.startsAt && Date.parse(entry.startsAt) >= now)
    .sort((left, right) => Date.parse(left.startsAt!) - Date.parse(right.startsAt!))
    .slice(0, 3);
  const dayLabel = (festivalDate: string | null) => festivalDate
    ? new Date(`${festivalDate}T12:00:00Z`).toLocaleDateString("en-GB", {
        weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
      })
    : "Day to be announced";

  const confirmLeaveEarly = () => {
    if (!myAttendance || myAttendance.status !== "attending") return;
    const confirmed = window.confirm(
      "Leave this festival early? Your completed activity progress will remain, but this attendance will end and future festival activities will no longer be available.",
    );
    if (confirmed) leaveEarly.mutate({ attendanceId: myAttendance.id });
  };

  return (
    <main className={uiV2Class}>
      {festivalDataError && <div role="alert" className="mx-auto max-w-6xl rounded-md border border-destructive/40 p-3 text-sm">Your festival wallet, attendance, keepsakes or check-in status could not be verified. Unverified information is hidden. <button type="button" className="underline" onClick={() => { if (walletError) void retryWallet(); if (eligibilityError) void retryEligibility(); if (attendanceError) void retryAttendance(); if (memorabiliaError) void retryMemorabilia(); }}>Retry verification</button></div>}
      <header className={uiV2Class ? "relative isolate overflow-hidden border-b bg-slate-950 p-3 text-white sm:p-5" : "relative isolate overflow-hidden bg-gradient-to-br from-violet-950 to-fuchsia-900 p-4 text-white sm:p-6 xl:p-10"}>
        <FestivalBrandArtwork festival={f} variant="backdrop" />
        <div className={uiV2Class ? "relative mx-auto flex max-w-6xl flex-col gap-3 md:flex-row md:items-center" : "relative mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-center"}>
          {(!uiV2Class || (verifiedFestivalLogo && failedFestivalLogo !== verifiedFestivalLogo)) && (
          <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-3 shadow-xl backdrop-blur md:h-36 md:w-36">
            {verifiedFestivalLogo && failedFestivalLogo !== verifiedFestivalLogo ? (
              <img src={verifiedFestivalLogo} alt={`${f.name} logo`} className="max-h-full max-w-full object-contain" onError={() => setFailedFestivalLogo(verifiedFestivalLogo)} />
            ) : <span className="text-center text-xl font-bold">{f.name}</span>}
          </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              <Badge>{eventPhaseLabel}</Badge>
              <Badge variant="outline" className="border-white/50 text-white">
                Ticket sales: {salesStatus}
              </Badge>
            </div>
            <h1 className={uiV2Class ? "mt-2 break-words text-2xl font-bold sm:text-4xl" : "mt-4 break-words text-3xl font-bold sm:text-5xl xl:text-6xl"}>{f.name}</h1>
            <p className="mt-3 max-w-3xl text-lg">{f.tagline}</p>
            <p className="mt-5">
              {f.city}, {f.country} · {formatFestivalEditionDate(f.startsAt, f.timezone)}–
              {formatFestivalEditionDate(f.endsAt, f.timezone)}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setActiveFestivalTab(featuredTab, true)}>
                {featuredAction}
              </Button>
              <Button variant="secondary" onClick={async () => { const destinationUrl = await referralAwareDestination(profileId, window.location.href, "festival_share"); setShareMoment({
                version: 1,
                type: "festival",
                id: f.id,
                eyebrow: "FESTIVAL",
                headline: f.name,
                subheadline: [f.city, f.country, f.tagline].filter(Boolean).join(" · "),
                metrics: [
                  { label: "Starts", value: formatFestivalEditionDate(f.startsAt, f.timezone, { day: "numeric", month: "short", year: "numeric" }) },
                  { label: "Line-up", value: String(confirmedLineup.length) + " acts" },
                  { label: "Stages", value: String(f.stages.length) },
                  ...(f.ticketSales ? [{ label: "Tickets sold", value: f.ticketSales.admissionTicketsSold.toLocaleString("en-GB") }] : []),
                ].slice(0, 4),
                artworkUrl: verifiedFestivalArtwork,
                destinationUrl,
                referralCode: null,
                createdAt: new Date().toISOString(),
              }); }}>
                <Share2 className="mr-2 h-4 w-4" /> Share Festival
              </Button>
            </div>
            <div className="mt-5">
              {cancelled ? (
                <p role="alert" className="text-lg font-semibold">This festival edition was cancelled. Ticket sales and festival check-in are closed. No refund is assumed. Check the published ticket terms.</p>
              ) : eventPhase === "upcoming" ? (
                <Countdown target={f.countdownTarget} />
              ) : eventPhase === "in_progress" ? (
                <p className="text-lg font-semibold">The Festival dates are under way. Check the line-up and timetable for the published programme.</p>
              ) : (
                <p className="text-lg font-semibold">The scheduled dates have ended. Final results follow Festival reconciliation.</p>
              )}
              <span className="text-xs">Festival local time: {f.timezone}</span>
            </div>
          </div>
        </div>
      </header>

      <div className={uiV2Class ? "mx-auto max-w-6xl min-w-0 p-3 md:p-4" : "mx-auto max-w-6xl p-4 md:p-8"}>
        {f.ticketSales && (
          <section aria-label="Festival ticket sales" className={uiV2Class ? "rm-game-panel mb-3 rounded-lg border bg-card p-3" : "mb-5 rounded-xl border bg-card p-4"}>
            <h2 className="mb-3 text-lg font-semibold">Ticket sales so far</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <p className="text-sm text-muted-foreground">Admission tickets sold</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums break-words">{f.ticketSales.admissionTicketsSold.toLocaleString("en-GB")}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Admission tickets available</p>
                <p className="text-2xl font-bold">{f.ticketSales.admissionTicketsAvailable.toLocaleString("en-GB")}</p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-sm text-muted-foreground">Admission allocation</p>
                <p className="text-2xl font-bold">{f.ticketSales.admissionTicketAllocation.toLocaleString("en-GB")}</p>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Sold counts reflect paid admission sales, not estimated attendance. Availability can change as sales and refunds are processed.</p>
          </section>
        )}
        {myAttendance && (
          <Card className="mb-4 border-emerald-500/40 bg-emerald-500/5">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{attendanceLabel(myAttendance.status)}</Badge>
                  <span className="text-sm capitalize text-muted-foreground">
                    {myAttendance.status.replaceAll("_", " ")}
                  </span>
                  {canCheckIn && (
                    <Badge className="bg-emerald-600">Ready to check in</Badge>
                  )}
                  {myWristband && (
                    <Badge variant="outline">Wristband issued</Badge>
                  )}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Admission ticket {myAttendance.ticketReference}
                  {myAttendance.includesCamping ? " · Camping included" : ""}
                  {myAttendance.includesVipArea ? " · VIP access" : ""}
                </p>
                {canDisplayFestivalCheckInMessage(Boolean(myCheckInEligibility), Boolean(walletError), Boolean(eligibilityError)) && myCheckInEligibility && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {checkInMessage(myCheckInEligibility)}
                  </p>
                )}
                {checkIn.isError && (
                  <p className="mt-2 text-sm text-destructive" role="alert">
                    {checkIn.error.message.replaceAll("_", " ")}
                  </p>
                )}
                {leaveEarly.isError && (
                  <p className="mt-2 text-sm text-destructive" role="alert">
                    {leaveEarly.error.message.replaceAll("_", " ")}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {canCheckIn && (
                  <Button
                    disabled={checkIn.isPending || leaveEarly.isPending}
                    onClick={() => checkIn.mutate({ attendanceId: myAttendance.id })}
                  >
                    {checkIn.isPending ? "Checking in…" : "Check in to festival"}
                  </Button>
                )}
                {myAttendance.status === "attending" && (
                  <Button
                    variant="outline"
                    disabled={checkIn.isPending || leaveEarly.isPending}
                    onClick={confirmLeaveEarly}
                  >
                    {leaveEarly.isPending ? "Leaving…" : "Leave festival early"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <section aria-label="Festival experience hub" className={uiV2Class ? "rm-game-panel mb-3 space-y-3 rounded-lg border bg-card p-3" : "mb-6 space-y-4 rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-950/10 via-background to-fuchsia-950/10 p-5"}>
          {!uiV2Class && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Explore the festival</p>
              <h2 className="mt-1 text-2xl font-bold">{f.name} experience</h2>
              <p className="text-sm text-muted-foreground">One place to explore performances, plan your visit and find your tickets.</p>
            </div>
            <Badge variant="secondary">{eventPhaseLabel}</Badge>
          </div>
          )}
          <div className={uiV2Class ? "grid grid-cols-3 gap-1.5 text-xs sm:gap-3 sm:text-sm [&>button]:min-w-0 [&>button]:p-2 [&>button]:[overflow-wrap:anywhere] sm:[&>button]:p-3" : "grid gap-3 sm:grid-cols-3"}>
            <button type="button" onClick={() => setActiveFestivalTab("lineup", true)} className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className="block text-2xl font-bold">{confirmedLineup.length}</span>
              <span className="font-semibold">Confirmed artists</span>
              <span className="block text-xs text-muted-foreground">Explore the line-up</span>
            </button>
            <button type="button" onClick={() => setActiveFestivalTab("grounds", true)} className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className="block text-2xl font-bold">{f.stages.length}</span>
              <span className="font-semibold">Festival stages</span>
              <span className="block text-xs text-muted-foreground">See published set times</span>
            </button>
            <button type="button" onClick={() => setActiveFestivalTab("tickets", true)} className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className="block text-2xl font-bold">{!profileId || walletError || walletWaiting ? "—" : myFestivalTickets.length}</span>
              <span className="font-semibold">My tickets</span>
              <span className="block text-xs text-muted-foreground">{!user ? "Sign in to view tickets" : !profileId ? "Select a character" : walletError ? "Verification unavailable" : walletWaiting ? "Verifying tickets" : "Open festival wallet"}</span>
            </button>
          </div>
          <div aria-label="Upcoming performances" className="space-y-2">
            <h3 className="font-semibold">Coming up on stage</h3>
            {upcomingPerformances.length ? (
              <div className="grid gap-2 md:grid-cols-3">{upcomingPerformances.map((entry) => (
                <div key={entry.id} className="rounded-lg border bg-card/80 p-3">
                  <p className="font-semibold">{entry.artistName}</p>
                  <p className="text-sm text-muted-foreground">{entry.stageName ?? "Stage to be announced"}</p>
                  <p className="text-xs">{formatFestivalEditionDate(entry.startsAt!, f.timezone)} · {formatFestivalEditionTime(entry.startsAt!, f.timezone)}</p>
                </div>
              ))}</div>
            ) : <p className="text-sm text-muted-foreground">No upcoming performance times are published. Check the line-up for announcements.</p>}
          </div>
        </section>

        <Tabs value={activeFestivalTab} onValueChange={setActiveFestivalTab}>
          <TabsList aria-label="Festival sections" className={uiV2Class ? "grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6" : "h-auto max-w-full flex-wrap justify-start gap-1"}>
            <TabsTrigger data-festival-tab="overview" value="overview">Overview</TabsTrigger>
            <TabsTrigger data-festival-tab="grounds" value="grounds">Stages & grounds</TabsTrigger>
            <TabsTrigger data-festival-tab="lineup" value="lineup">Line-up</TabsTrigger>
            <TabsTrigger data-festival-tab="timetable" value="timetable">Timetable</TabsTrigger>
            <TabsTrigger data-festival-tab="tickets" value="tickets">Tickets</TabsTrigger>
            <TabsTrigger data-festival-tab="information" value="information">Information</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <Card>
              <CardContent className="pt-6">
                <p>{f.description}</p>
                <section aria-labelledby="festival-sponsors-title" className="mt-8 space-y-4">
                  <h2 id="festival-sponsors-title" className="text-2xl font-bold">Festival partners</h2>
                  {sponsorAudit.missingLogos > 0 && (
                    <p role="status" className="text-sm text-muted-foreground">
                      Some partner logos are awaiting publication. Confirmed partners remain listed by name.
                    </p>
                  )}
                  {publishedSponsors.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Festival partners have not been announced yet.</p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {publishedSponsors.map((s) => (
                        <div key={s.id} className={`rounded-xl border p-4 ${isMainFestivalSponsor(s) ? "border-primary/40 bg-primary/5 sm:col-span-2 lg:col-span-3" : ""}`}>
                          <SponsorIdentity name={s.name} logoReference={s.logoReference} />
                          {isMainFestivalSponsor(s) && <Badge className="mt-3">Main sponsor</Badge>}
                          <h3 className="mt-3 font-semibold">{s.name}</h3>
                          <p className="text-sm text-muted-foreground">{s.relationshipLabel}</p>
                          {s.sponsoredArea && <p className="mt-1 text-sm">Supporting {s.sponsoredArea}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="grounds">
            <FestivalGrounds key={f.id} slug={f.slug} festivalLaunchId={f.festivalLaunchId ?? ""} festivalEditionId={f.editionId} cancelled={cancelled} stages={f.stages} lineup={confirmedLineup} timezone={f.timezone} city={f.city} country={f.country} startsAt={f.startsAt} endsAt={f.endsAt} visitorInformation={f.information} onViewTimetable={() => setActiveFestivalTab("timetable", true)} />
          </TabsContent>

          <TabsContent value="lineup">
            <section aria-label="Confirmed festival line-up" className="space-y-4">
              <FestivalLineupPoster editionId={f.editionId} name={f.name} place={[f.city, f.country].filter(Boolean).join(", ")} dates={formatFestivalEditionDate(f.startsAt, f.timezone)} artists={confirmedLineup.map((e) => e.artistName ?? "")} />
              <div>
                <h2 className="text-xl font-bold">Confirmed line-up</h2>
                <p className="text-sm text-muted-foreground">
                  {confirmedLineup.length} confirmed act{confirmedLineup.length === 1 ? "" : "s"}.
                  Stage assignments and performance times appear when published.
                </p>
              </div>
              {confirmedLineup.length === 0 ? (
                <p className="rounded-lg border p-4 text-sm text-muted-foreground">
                  No acts have been announced yet.
                </p>
              ) : (
                Array.from(new Set(confirmedLineup.map((entry) => entry.festivalDate ?? "")))
                  .sort((left, right) => left.localeCompare(right))
                  .map((day) => (
                    <div key={day} className="space-y-2">
                      <h3 className="font-semibold">{dayLabel(day || null)}</h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {confirmedLineup.filter((entry) => (entry.festivalDate ?? "") === day).map((entry) => (
                          <Card key={entry.id} className="overflow-hidden">
                            <FestivalLineupRibbon act={entry} />
                            <CardHeader>
                              <CardTitle className="flex flex-wrap items-center gap-2">
                                {entry.artistName}
                                {entry.billingPosition === "headliner" && <Badge>Headliner</Badge>}
                                {entry.artistType === "dj" && <Badge variant="secondary">DJ</Badge>}
                                {entry.artistType === "npc" && <Badge variant="outline">NPC band</Badge>}
                              </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-1 text-sm">
                              {entry.genre && <p className="text-muted-foreground">{entry.genre}</p>}
                              <p>{entry.stageName ?? "Stage to be announced"}</p>
                              <p>
                                {entry.startsAt
                                  ? formatFestivalEditionTime(entry.startsAt, f.timezone)
                                  : "Performance time to be announced"}
                              </p>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </div>
                  ))
              )}
            </section>
          </TabsContent>

          <TabsContent value="timetable">
            <FestivalPublishedTimetable key={f.id} performances={publishedPerformances} timezone={f.timezone} now={now} cancelled={cancelled} />
          </TabsContent>

          <TabsContent value="tickets">
            {user && (
              <Card className="mb-4">
                <CardHeader>
                  <CardTitle>My Festival Wallet</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {walletError ? (
                    <div role="alert" className="space-y-2">
                      <p>We could not verify your festival tickets. Your wallet is temporarily unavailable; this does not mean you have no tickets.</p>
                      <Button type="button" variant="outline" onClick={() => void retryWallet()}>Retry ticket wallet</Button>
                    </div>
                  ) : walletWaiting ? (
                    <p className="text-sm text-muted-foreground" role="status">Verifying your tickets for this character…</p>
                  ) : !profileId ? (
                    <p className="text-sm text-muted-foreground" role="status">Select an active character to view their festival tickets.</p>
                  ) : (<>
                  {myFestivalTickets.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      You do not have tickets for this festival yet. A valid admission ticket automatically issues one festival wristband to your character inventory.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {myFestivalTickets.map((ticket) => (
                        <div key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                          <div>
                            <p className="font-medium capitalize">{ticket.ticketType.replaceAll("_", " ")}</p>
                            <p className="text-xs text-muted-foreground">{ticket.ticketReference}</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary" className="capitalize">{ticket.productClass.replaceAll("_", " ")}</Badge>
                            <Badge variant="outline" className="capitalize">{ticket.status}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {memorabiliaError ? (
                    <div role="alert" className="space-y-2">
                      <p>Festival keepsakes could not be verified. The status of your wristband is unknown.</p>
                      <Button type="button" variant="outline" onClick={() => void retryMemorabilia()}>Retry festival keepsakes</Button>
                    </div>
                  ) : memorabiliaPending ? (
                    <p className="text-sm text-muted-foreground" role="status">Verifying your festival keepsakes…</p>
                  ) : myWristband ? (
                    <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-emerald-600">Wristband issued</Badge>
                        <strong>{myWristband.displayName}</strong>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Issued automatically with your admission. It is also stored in Inventory → Festival Keepsakes.
                      </p>
                    </div>
                  ) : hasAdmissionTicket ? (
                    <p className="text-sm text-muted-foreground" role="status">
                      Your admission is valid. The festival wristband is being reconciled to your inventory.
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Add-ons and upgrades do not issue extra wristbands; one wristband is linked to the character’s admission for this festival edition.
                    </p>
                  )}
                  </>)}
                </CardContent>
              </Card>
            )}

            {eventPhase === "dates_ended" && <p role="status" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">This festival has ended. Ticket purchases are closed; existing tickets remain available in your wallet.</p>}
            {cancelled && <p role="alert" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">This edition was cancelled. No new tickets can be purchased. Any cancellation and refund details are shown only when published by the organiser.</p>}
            {!cancelled && eventPhase !== "dates_ended" && f.launchStatus !== "tickets_on_sale" && <p role="status" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">Ticket sales are not currently open. You can still review ticket types and any tickets in your wallet.</p>}
            {!f.festivalLaunchId && <p role="alert" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">Ticket purchasing is temporarily unavailable because this festival's launch identity could not be verified. Your existing wallet remains available. <button type="button" className="underline" onClick={() => void retryPublicFestival()}>Retry verification</button></p>}
            {user && !profileId && (
              <p role="status" className="mb-4 rounded-lg border p-3 text-sm">Select an active character from the Character menu before purchasing tickets.</p>
            )}
            <section className="grid gap-4 md:grid-cols-2">
              {f.ticketProducts.map((p) => {
                const limit = Math.min(p.purchaseLimit, p.availableQuantity);
                const quantity = quantities[p.id] ?? 1;
                const validQuantity = Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= limit;
                const salesOpen = !!f.festivalLaunchId && eventPhase !== "dates_ended"
                  && !(f.soldOut && p.productClass === "admission")
                  && f.launchStatus === "tickets_on_sale" && p.saleStatus === "tickets_on_sale"
                  && Number.isSafeInteger(limit) && limit > 0;
                const canSubmit = salesOpen && hasPurchasingCharacter && validQuantity && !buy.isPending;
                return (
                  <Card key={p.id}>
                    <CardHeader><CardTitle>{p.name}</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-2xl font-bold">{formatFestivalLaunchMoney(p.totalMinor, p.currency)}</p>
                      <p>{p.accessStartDate}–{p.accessEndDate} · {f.soldOut && p.productClass === "admission" ? "Admission sold out" : `${p.availableQuantity} available`}</p>
                      {p.productClass !== "admission" && (
                        <p className="text-sm text-amber-600">
                          This is an add-on or upgrade and does not grant Festival admission.
                        </p>
                      )}
                      <label className="block">
                        Quantity
                        <input
                          aria-label={`Quantity for ${p.name}`}
                          className="ml-2 w-16 rounded border bg-background p-2"
                          type="number"
                          min={1}
                          max={salesOpen ? limit : undefined}
                          aria-invalid={salesOpen && !validQuantity}
                          value={quantities[p.id] ?? 1}
                          disabled={!salesOpen || buy.isPending}
                          onChange={(e) => setQuantities((previous) => ({ ...previous, [p.id]: Number(e.target.value) }))}
                        />
                      </label>
                      {salesOpen && !validQuantity && <p role="alert">Enter a whole quantity from 1 to {limit}.</p>}
                      {!user && salesOpen && (
                        <Button asChild variant="outline"><Link to="/auth">Sign in to purchase</Link></Button>
                      )}
                      {user && <Button
                        disabled={!canSubmit}
                        onClick={() => {
                          if (!canSubmit || !f.festivalLaunchId || purchaseInFlight.current) return;
                          const idempotencyKey = crypto.randomUUID();
                          purchaseInFlight.current = true;
                          buy.reset();
                          setActivePurchaseProductId(p.id);
                          buy.mutate({
                            festivalLaunchId: f.festivalLaunchId,
                            ticketProductId: p.id,
                            quantity,
                            idempotencyKey,
                          }, { onSettled: () => { purchaseInFlight.current = false; } });
                        }}
                      >
                        {buy.isPending && activePurchaseProductId === p.id ? "Completing purchase…" : !hasPurchasingCharacter ? "Select a character" : !f.festivalLaunchId ? "Sales verification pending" : eventPhase === "dates_ended" ? "Festival ended" : p.availableQuantity === 0 || (f.soldOut && p.productClass === "admission") ? "Sold out" : !salesOpen ? "Sales unavailable" : "Confirm purchase"}
                      </Button>}
                      {buy.isError && activePurchaseProductId === p.id && <p role="alert">{buy.error.message.replaceAll("_", " ")}</p>}
                      {buy.isSuccess && activePurchaseProductId === p.id && (
                        <p role="status">Purchase complete. {buy.data.tickets.length} ticket(s) issued.</p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </section>
          </TabsContent>

          <TabsContent value="information">
            <FestivalVisitorGuide edition={f} phase={eventPhase}
              onViewTimetable={() => setActiveFestivalTab("timetable", true)}
              onViewTickets={() => setActiveFestivalTab("tickets", true)} />
          </TabsContent>
        </Tabs>
      </div>
      <ShareMomentSheet moment={shareMoment} open={!!shareMoment} onOpenChange={(open) => { if (!open) setShareMoment(null); }} />
    </main>
  );
}
