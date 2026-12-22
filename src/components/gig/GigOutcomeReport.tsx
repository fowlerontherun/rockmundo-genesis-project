import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { renderMetricValue } from "@/features/gig-experience/reportMetric";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Activity, Banknote, CalendarClock, CircleDot, Clock, DollarSign, DoorOpen, Flag, Mic2, Music, Share2, Sparkles, Star, TrendingUp, Users } from "lucide-react";
import type { GearModifierEffects } from "@/utils/gearModifiers";
import type { GearOutcomeNarrative } from "@/utils/gigNarrative";
import type { GigXpSummary } from "@/utils/gigXpCalculator";
import type { FanConversionResult } from "@/utils/fanConversionCalculator";
import type { GigMoment } from "@/utils/momentHighlightsGenerator";
import type { VenueRelationshipResult } from "@/utils/venueRelationshipCalculator";
import type { ChemistryMoment } from "@/utils/bandChemistryEffects";
import { calculateLiveSetup } from "@/utils/liveSetup";
import type { GigExperienceDTO, GigExperienceSongDTO } from "@/features/gig-experience/types";
import { metricValue } from "@/features/gig-experience/reportMetric";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { LessonsPanel } from "./outcome/LessonsPanel";
import { GigCrewProgressReport } from "./GigCrewProgressReport";
import { HalloweenGigRewardSummary } from "./HalloweenGigRewardSummary";
import { bestSong, contributionTotal, crowdLabel, headlineFromExperience, money, numberFormat, pct, score, songScore, weakestSong } from "./outcome/reportUtils";
import { referralShareOnCooldown } from "@/lib/referralShare";
import { referralUrlWithParams } from "@/features/shareable-moments/share";
import { AvatarShareStudio } from "@/features/shareable-moments/CharacterShareStudio";
import type { CharacterProfileShareMoment } from "@/features/shareable-moments/characterProfile";
import { shouldOfferSharePrompt } from "@/features/shareable-moments/prompts";
import { referralAwareDestination } from "@/features/shareable-moments/referralDestination";

interface LegacyOutcome { overall_rating: number; actual_attendance: number; attendance_percentage: number; ticket_revenue: number; merch_sales: number; total_revenue: number; crew_costs: number; equipment_wear_cost: number; net_profit: number; fame_gained: number; chemistry_impact: number; gig_song_performances?: Array<{ song_id: string; position: number; performance_score: number; song_quality_contrib: number; rehearsal_contrib: number; chemistry_contrib: number; equipment_contrib: number; crew_contrib: number; member_skill_contrib: number; crowd_response: string; song_title?: string | null; performance_item_name?: string | null; }>; equipment_quality_avg?: number | null; crew_skill_avg?: number | null; band_chemistry_level?: number | null; member_skill_avg?: number | null; merch_items_sold?: number | null; xp_breakdown?: unknown; }
interface Props { isOpen: boolean; onClose: () => void; outcome: LegacyOutcome | null; venueName: string; venueCapacity: number; songs?: Array<{ id: string; title: string }>; gearEffects?: GearModifierEffects | null; gearNarrative?: GearOutcomeNarrative | null; xpSummary?: GigXpSummary | null; fanConversion?: FanConversionResult | null; momentHighlights?: GigMoment[] | null; venueRelationship?: VenueRelationshipResult | null; chemistryMoments?: ChemistryMoment[] | null; chemistryLevel?: number; chemistryChange?: number; merchItemsSold?: number; ticketPrice?: number; stageBehaviorUsed?: string | null; bandId?: string | null; gigId?: string | null; experience?: GigExperienceDTO | null; }

type TimelineItem = { key: string; time: string; label: string; detail: string; tone: string; icon: React.ReactNode; songId?: string };

const legacyPostConsequences: GigExperienceDTO["postConsequences"] = {
  processingStatus: "legacy_missing",
  processingVersion: null,
  processedAt: null,
  liveReputationDelta: { status: "legacy_missing", reason: "Legacy report has no post-gig consequence data" },
  fanDelta: { status: "legacy_missing", reason: "Legacy report has no post-gig consequence data" },
  followerDelta: { status: "legacy_missing", reason: "Legacy report has no post-gig consequence data" },
  bookingDemandDelta: { status: "legacy_missing", reason: "Legacy report has no post-gig consequence data" },
  mediaCoverage: { status: "legacy_missing", reason: "Legacy report has no media coverage summary" },
  timeline: [],
  nextActions: [],
  consequences: [],
};

const signedChange = (value: number) => (value > 0 ? "+" : "") + numberFormat.format(value);

export function GigOutcomeReport(props: Props) {
  const { profileId } = useActiveProfile();
  if (!props.isOpen) return null;
  const key = JSON.stringify([profileId, props.gigId, props.experience?.gig.id, props.venueName]);
  return <ReportSession key={key} {...props} profileId={profileId} />;
}

const ReportSession = ({ profileId, isOpen, onClose, outcome, venueName, venueCapacity, songs, experience, xpSummary, fanConversion, momentHighlights, venueRelationship, chemistryMoments, chemistryLevel = 50, chemistryChange = 0, merchItemsSold = 0, ticketPrice = 20, stageBehaviorUsed, gigId }: Props & { profileId: string | null }) => {
  const report = useMemo(() => experience ?? legacyToExperience(
    outcome, venueName, venueCapacity, songs ?? [], merchItemsSold, chemistryChange, stageBehaviorUsed,
  ), [experience, outcome, venueName, venueCapacity, songs, merchItemsSold, chemistryChange, stageBehaviorUsed]);
  const processing = report ? (report.viewer.ready === false || report.gig.status === "processing") : false;
  const [shareInvite, setShareInvite] = useState<{ url: string; text: string } | null>(null);
  const [shareMoment, setShareMoment] = useState<CharacterProfileShareMoment | null>(null);
  useEffect(() => {
    if (!isOpen || !report || processing || ["cancelled", "canceled", "abandoned"].includes(report.gig.status)) return;
    if (!profileId) return;
    const key = "rockmundo_gig_referral_share_at";
    const last = Number(localStorage.getItem(key) || 0);
    if (Date.now() - last < 7 * 24 * 60 * 60 * 1000) return;
    let active = true;
    void (async () => {
      const { data, error } = await supabase.rpc("get_referral_dashboard", { p_profile_id: profileId });
      if (!active || error || !data || typeof data !== "object" || Array.isArray(data)
          || typeof data.code !== "string" || !data.code) return;
      const url = referralUrlWithParams(data.code, { source: "gig_share" });
      setShareInvite({ url, text: `I just played ${report.gig.venue.name} in RockMundo. Start your own music career and join me.` });
    })();
    return () => { active = false; };
  }, [isOpen, processing, profileId, report]);
  useEffect(() => {
    if (!isOpen || !report || processing || ["cancelled", "canceled", "abandoned"].includes(report.gig.status) || shareMoment) return;
    const h = headlineFromExperience(report);
    const soldOut = h.capacity > 0 && h.attendance >= h.capacity;
    const exceptionalGrade = ["S", "S+", "A+"].includes(String(h.grade).toUpperCase());
    if (!soldOut && !exceptionalGrade) return;
    const sourceId = report.gig.id || gigId || report.gig.venue.name;
    if (!shouldOfferSharePrompt("gig-highlight", sourceId)) return;
    let active = true;
    void (async () => {
      const destinationUrl = await referralAwareDestination(profileId, window.location.href, "gig_share");
      if (!active) return;
      setShareMoment({
      version: 1,
      promptOnly: true,
      promptKind: "gig-highlight",
      promptSourceId: sourceId,
      promptLabel: "Share gig highlight",
      type: "gig_result",
      id: report.gig.id,
      eyebrow: soldOut ? "SOLD OUT" : "LIVE HIGHLIGHT",
      headline: report.gig.venue.name,
      subheadline: soldOut ? "Sold-out RockMundo show" : `${h.grade} performance`,
      metrics: [{ label: "Grade", value: h.grade }, { label: "Attendance", value: `${numberFormat.format(h.attendance)} / ${numberFormat.format(h.capacity)}` }, { label: "Fame gained", value: renderMetricValue(report.headline.fameGained, signedChange) }],
      destinationUrl,
      referralCode: null,
      createdAt: new Date().toISOString(),
    });
    })();
    return () => { active = false; };
  }, [isOpen, processing, report, gigId, shareMoment, profileId]);

  if (!report) return null;
  const cancelled = ["cancelled", "canceled", "abandoned"].includes(report.gig.status);

  return <><Dialog open={isOpen} onOpenChange={onClose}>
    <DialogContent className={uiV2Class ? `${uiV2Class} w-[96vw] max-w-6xl max-h-[92dvh] overflow-y-auto p-0 sm:p-4` : "w-[96vw] max-w-6xl max-h-[92vh] overflow-y-auto p-0 sm:p-6"} aria-describedby="gig-report-summary">
      <DialogHeader className="sr-only"><DialogTitle>Gig Performance Report</DialogTitle></DialogHeader>
      <main className="space-y-4 p-3 sm:p-0">
        <HeadlineResult experience={report} onClose={onClose} processing={processing} cancelled={cancelled} shareInvite={shareInvite} onShareMoment={setShareMoment} />
        <p id="gig-report-summary" className="sr-only">{processing || cancelled ? "Gig status and venue." : "Post-gig report with headline result, performance story, lessons, timeline, and detailed analysis."}</p>
        {processing ? <EmptyState title="Results processing" body="The authoritative outcome is still being prepared. Rewards and progression will appear when processing finishes." /> : cancelled ? <EmptyState title="Gig did not complete" body="This report is limited because the gig was cancelled or abandoned before a full outcome could be recorded." /> : <>
          <HalloweenGigRewardSummary xpBreakdown={outcome?.xp_breakdown} profileId={profileId} />
          <PerformanceStory experience={report} momentHighlights={momentHighlights} />
          <LessonsPanel experience={report} />
          {gigId ? <GigCrewProgressReport gigId={gigId} visible={isOpen} /> : null}
          <DetailedAnalysis experience={report} xpSummary={xpSummary} fanConversion={fanConversion} venueRelationship={venueRelationship} chemistryMoments={chemistryMoments} chemistryLevel={chemistryLevel} ticketPrice={ticketPrice} />
        </>}
      </main>
    </DialogContent>
  </Dialog>{shareMoment && <AvatarShareStudio moment={shareMoment} open={true} onOpenChange={(open) => { if (!open) setShareMoment(null); }} />}</>;
};

function HeadlineResult({ experience, onClose, processing, cancelled, shareInvite, onShareMoment }: { experience: GigExperienceDTO; onClose: () => void; processing: boolean; cancelled: boolean; shareInvite: { url: string; text: string } | null; onShareMoment: (moment: CharacterProfileShareMoment) => void }) {
  const h = headlineFromExperience(experience); const best = bestSong(experience.songs); const weak = weakestSong(experience.songs);
  const verdict = cancelled ? "Gig cancelled" : processing ? "Outcome processing" : experience.headline.verdict;
  if (cancelled || processing) {
    return <header className="flex flex-wrap items-center justify-between gap-3 border-b p-3 pr-10">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <h1 className="text-xl font-semibold">{verdict}</h1>
        <p className="text-sm text-muted-foreground">{experience.gig.venue.name}</p>
      </div>
      <Button variant="outline" onClick={onClose}>Continue</Button>
    </header>;
  }
  return <section className={uiV2Class ? "rm-game-panel rounded-lg border bg-card p-3" : "sticky top-0 z-10 -mx-3 rounded-b-2xl border bg-background/95 p-4 shadow-sm backdrop-blur sm:static sm:mx-0 sm:rounded-2xl"} aria-labelledby="headline-result-heading">
    <div className="grid gap-4 lg:grid-cols-[1.15fr_2fr]">
      <div className="min-w-0 [overflow-wrap:anywhere]"><h1 id="headline-result-heading" className="text-sm text-muted-foreground">Headline result</h1><p className={uiV2Class ? "text-4xl font-black tracking-tight text-primary" : "text-5xl font-black tracking-tight sm:text-7xl"}>{uiV2Class && experience.headline.overallRating.status !== "available" && experience.headline.performanceGrade.status !== "available" ? "—" : h.grade}</p><p className="text-lg font-semibold">{verdict}</p><p className="text-sm text-muted-foreground">{experience.gig.venue.name}</p></div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Metric icon={<Users />} label="Attendance" value={uiV2Class ? `${renderMetricValue(experience.headline.attendance, v => numberFormat.format(v))} / ${renderMetricValue(experience.headline.capacity, v => numberFormat.format(v))}` : `${numberFormat.format(h.attendance)} / ${numberFormat.format(h.capacity)}`} detail={uiV2Class && (experience.headline.attendance.status !== "available" || experience.headline.capacity.status !== "available" || h.capacity <= 0) ? "Occupancy unavailable" : pct(h.attendancePercent)} />
        <Metric icon={<CircleDot />} label="Performance" value={renderMetricValue(experience.headline.overallRating, score)} detail="Overall rating" />
        <Metric icon={<DollarSign />} label="Profit" value={uiV2Class ? renderMetricValue(experience.headline.netProfit, money) : money(metricValue(experience.headline.netProfit, 0))} detail="Net result" good={uiV2Class && experience.headline.netProfit.status !== "available" ? undefined : metricValue(experience.headline.netProfit, 0) >= 0} />
        <Metric icon={<TrendingUp />} label="Growth"
          value={renderMetricValue(experience.headline.fansGained, value => `${signedChange(value)} fans`)}
          detail={renderMetricValue(experience.headline.fameGained, value => `${signedChange(value)} fame`)} />
        {uiV2Class && <Metric icon={<Star />} label="XP awarded" value={renderMetricValue(experience.progression.totalXpAwarded, v => numberFormat.format(v))} detail="Recorded progression" />}
        <Metric icon={<Music />} label="Best song" value={best?.title ?? metricValue(experience.headline.bestSongTitle, "Unknown")} detail={best ? score(songScore(best)) : "Score not recorded"} />
        <Metric icon={<Sparkles />} label="Weakest moment" value={weak ? `${weak.title} struggled` : "None recorded"} detail={weak ? score(songScore(weak)) : "Evidence from setlist scores"} />
        <div className="col-span-2 flex flex-wrap gap-2 md:col-span-2"><Button onClick={onClose}>Continue</Button><Button variant="secondary" asChild><a href="#performance-story">Performance Story</a></Button><Button variant="outline" asChild><a href="#detailed-analysis">Detailed Analysis</a></Button>{shareInvite ? <Button variant="outline" onClick={async () => {
          const key = "rockmundo_gig_referral_share_at";
          if (referralShareOnCooldown(key)) {
            toast.info("You shared a gig recently. Try again later.");
            return;
          }
          onShareMoment({ version: 1, type: "gig_result", id: experience.gig.id, eyebrow: "LIVE RESULT", headline: experience.gig.venue.name, subheadline: experience.headline.verdict, metrics: [{ label: "Grade", value: h.grade }, { label: "Attendance", value: `${numberFormat.format(h.attendance)} / ${numberFormat.format(h.capacity)}` }, { label: "Fame gained", value: renderMetricValue(experience.headline.fameGained, signedChange) }], destinationUrl: shareInvite.url, referralCode: null, shareCooldownKey: key, createdAt: new Date().toISOString() });
        }}><Share2 className="mr-2 h-4 w-4" />Share gig result</Button> : null}</div>
      </div>
    </div>
  </section>;
}
function Metric({ icon, label, value, detail, good }: { icon: React.ReactNode; label: string; value: string; detail: string; good?: boolean }) { return <div className="min-w-0 rounded-xl border bg-card p-3 [overflow-wrap:anywhere]"><div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">{icon}<span>{label}</span></div><p className={good === false ? "font-bold text-destructive" : "font-bold"}>{value}</p><p className="text-xs text-muted-foreground">{detail}</p></div>; }

function PerformanceStory({ experience, momentHighlights }: { experience: GigExperienceDTO; momentHighlights?: GigMoment[] | null }) { const timeline = buildTimeline(experience);
  const highlights = [...new Set(momentHighlights?.map(moment => moment.description))]
    .filter(text => text && text !== experience.headline.verdict && !timeline.some(item => item.detail === text));
  return <section id="performance-story" className="space-y-4 scroll-mt-24" aria-labelledby="story-heading"><h2 id="story-heading" className="text-2xl font-bold">Performance Story</h2><Card><CardContent className="grid gap-3 p-4 sm:grid-cols-2"><Metric icon={<Mic2 />} label="Lineup" value={`${experience.performers.length || "No"} performers`} detail={experience.performers.map((p) => p.roleOrInstrument).filter(Boolean).slice(0, 4).join(", ") || "Roles not recorded"} /><Metric icon={<Music />} label="Setlist" value={experience.songs.length ? `${experience.songs.length} songs` : "Not recorded"} detail={experience.songs.length ? `Opened with ${experience.songs[0].title}` : "Opener not recorded"} /></CardContent></Card><GigTimeline items={timeline} /><div className="grid gap-3 lg:grid-cols-2">{experience.songs.length ? experience.songs.map((song) => <SongPerformanceCard key={song.id} song={song} />) : <EmptyState title="Missing songs" body="This report has no song-by-song rows. It may be a legacy or incomplete report." />}</div><PerformerHighlights experience={experience} />{highlights.length > 0 && <Card><CardHeader><CardTitle>Highlights and important events</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">{highlights.map(text => <p key={text} className="rounded-md bg-muted/50 p-2">{text}</p>)}</CardContent></Card>}</section>; }
function buildTimeline(experience: GigExperienceDTO): TimelineItem[] { const items: TimelineItem[] = [{ key:"doors", time:"T-30", label:"Doors open", detail:`${experience.gig.venue.name} opens to the crowd.`, tone:"bg-slate-500", icon:<DoorOpen /> }, { key:"crowd", time:"T-10", label:"Crowd enters", detail:`${numberFormat.format(metricValue(experience.headline.attendance, 0))} fans take their places.`, tone:"bg-blue-500", icon:<Users /> }, { key:"band", time:"T+0", label:"Band enters", detail:"The band walks on stage.", tone:"bg-purple-500", icon:<Mic2 /> }]; experience.songs.forEach((song, index) => { items.push({ key:song.id, time:`+${index * 4 + 1}m`, label:"Song starts", detail:`${song.position}. ${song.title} — ${score(songScore(song))}, ${crowdLabel(song)} crowd.`, tone:songScore(song) >= 18 ? "bg-green-500" : songScore(song) < 12 ? "bg-red-500" : "bg-amber-500", icon:<Music />, songId:song.id }); }); const best = bestSong(experience.songs); const weak = weakestSong(experience.songs); if (best) items.push({ key:"highlight", time:"Peak", label:"Highlight", detail:`${best.title} becomes the biggest high point.`, tone:"bg-green-600", icon:<Sparkles />, songId:best.id }); if (weak) items.push({ key:"turning", time:"Shift", label:"Turning point", detail:`${weak.title} defines the main risk in the set.`, tone:"bg-amber-600", icon:<Activity />, songId:weak.id }); items.push({ key:"encore", time:"Finale", label:"Encore", detail: metricValue(experience.headline.overallRating, 0) >= 20 ? "The crowd would have welcomed more." : "No encore momentum was confirmed.", tone:"bg-indigo-500", icon:<Star /> }, { key:"result", time:"End", label:"Result", detail: renderMetricValue(experience.headline.overallRating, value => `Final score: ${score(value)}`), tone:"bg-primary", icon:<Flag /> }); return items; }
function GigTimeline({ items }: { items: TimelineItem[] }) { return <Card><CardHeader><CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5" />Gig timeline</CardTitle></CardHeader><CardContent><ol className="space-y-3" aria-label="Chronological gig timeline">{items.map((item) => <li key={item.key} className="grid grid-cols-[4rem_1.5rem_1fr] gap-3"><span className="text-xs text-muted-foreground">{item.time}</span><span className={`mt-1 flex h-6 w-6 items-center justify-center rounded-full text-white ${item.tone}`} aria-hidden="true">{item.icon}</span><div><p className="font-semibold">{item.label}</p><p className="text-sm text-muted-foreground">{item.detail}</p></div></li>)}</ol></CardContent></Card>; }
function SongPerformanceCard({ song }: { song: GigExperienceSongDTO }) {
  const s = songScore(song);
  const contributions = [
    ["Song quality", metricValue(song.contributions.songQuality, 0)],
    ["Rehearsal", metricValue(song.contributions.rehearsal, 0)],
    ["Chemistry", metricValue(song.contributions.chemistry, 0)],
    ["Live Setup", metricValue(song.contributions.equipment, 0) + metricValue(song.contributions.crew, 0)],
    ["Member skill", metricValue(song.contributions.memberSkill, 0)],
  ] as const;
  return <Accordion type="single" collapsible><AccordionItem value={song.id} className="rounded-xl border px-4"><AccordionTrigger aria-label={`Expand details for ${song.title}`}><div className="flex w-full flex-col text-left sm:flex-row sm:items-center sm:justify-between"><span className="font-semibold">#{song.position} {song.title}</span><span className="text-sm text-muted-foreground">{score(s)} · {crowdLabel(song)}</span></div></AccordionTrigger><AccordionContent><div className="space-y-3"><Progress value={(s / 25) * 100} /><p className="text-sm">Best moment: {s >= 18 ? "crowd lift" : "completed without a standout peak"}. Problems: {s < 12 ? "score dragged below target" : "no major issue confirmed"}. Contribution: {contributionTotal(song).toFixed(1)} combined factor points.</p><div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">{contributions.map(([label, value]) => <span key={label} className="rounded bg-muted/50 p-2">{label}: {value.toFixed(1)}</span>)}</div><p className="text-xs text-muted-foreground">Live Setup combines Band Equipment and Show Crew. Personal Gear remains inside the individual member-skill contribution.</p></div></AccordionContent></AccordionItem></Accordion>;
}
function PerformerHighlights({ experience }: { experience: GigExperienceDTO }) { return <Card><CardHeader><CardTitle>Performer highlights</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{experience.performers.length ? experience.performers.map((p) => <Accordion key={p.id} type="single" collapsible><AccordionItem value={p.id} className="rounded-xl border px-3"><AccordionTrigger><div className="flex items-center gap-3"><Avatar><AvatarFallback>{p.displayName.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar><span className="text-left"><span className="block font-semibold">{p.displayName}</span><span className="text-xs text-muted-foreground">{p.roleOrInstrument ?? "Performer"} · Contribution recorded</span></span></div></AccordionTrigger><AccordionContent><p className="text-sm text-muted-foreground">Detailed performer outcome statistics are limited in the current DTO; this card avoids inventing unsupported weaknesses or moments.</p></AccordionContent></AccordionItem></Accordion>) : <p className="text-sm text-muted-foreground">No performer rows were available for this report.</p>}</CardContent></Card>; }
function DetailedAnalysis({ experience, xpSummary, fanConversion, venueRelationship, chemistryMoments, chemistryLevel, ticketPrice }: { experience: GigExperienceDTO; xpSummary?: GigXpSummary | null; fanConversion?: FanConversionResult | null; venueRelationship?: VenueRelationshipResult | null; chemistryMoments?: ChemistryMoment[] | null; chemistryLevel: number; ticketPrice: number }) { return <section id="detailed-analysis" className="scroll-mt-24" aria-labelledby="analysis-heading"><h2 id="analysis-heading" className="mb-3 text-2xl font-bold">Detailed Analysis</h2><Accordion type="multiple" className="space-y-3"><AccordionItem value="finances" className="rounded-xl border px-4"><AccordionTrigger><span className="flex items-center gap-2"><Banknote className="h-4 w-4" />Financial summary</span></AccordionTrigger><AccordionContent><FinancialSummary experience={experience} ticketPrice={ticketPrice} /></AccordionContent></AccordionItem><AccordionItem value="technical" className="rounded-xl border px-4"><AccordionTrigger>Technical breakdown</AccordionTrigger><AccordionContent><TechnicalBreakdown experience={experience} chemistryLevel={chemistryLevel} chemistryMoments={chemistryMoments} /></AccordionContent></AccordionItem><AccordionItem value="rewards" className="rounded-xl border px-4"><AccordionTrigger>XP, rewards, and legacy information</AccordionTrigger><AccordionContent><pre className="whitespace-pre-wrap rounded bg-muted/50 p-3 text-xs">{JSON.stringify({ xpSummary, fanConversion, venueRelationship, progression: experience.progression, warnings: experience.analysis.warnings }, null, 2)}</pre></AccordionContent></AccordionItem></Accordion></section>; }
function FinancialSummary({ experience, ticketPrice }: { experience: GigExperienceDTO; ticketPrice: number }) {
  const f = experience.finances;
  if (uiV2Class) {
    const rows = [
      {label:"Tickets (gross)", metric:f.ticketRevenue},
      {label:"Merchandise", metric:f.merchRevenue},
      {label:"Total recorded revenue", metric:f.totalRevenue},
      {label:"Venue cost", metric:f.venueCost},
      {label:"Crew / event staffing", metric:f.crewCosts},
      {label:"Equipment wear", metric:f.equipmentWearCost},
      {label:"Total recorded costs", metric:f.totalCosts},
      {label:"Profit before tax", metric:f.netProfit},
      {label:"City income tax", metric:f.cityIncomeTax},
      {label:"Record-label share", metric:f.labelCut},
      {label:"Paid to band", metric:f.bandPayout},
    ];
    return <div className="space-y-2">
      <dl className="divide-y rounded-md border bg-card text-sm">
        {rows.map(({label, metric}) => <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1 p-2"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{metric ? renderMetricValue(metric, money) : "Not recorded"}</dd></div>)}
      </dl>
      <p className="text-xs text-muted-foreground">Values are recorded amounts, not additional payments or estimates. Booking fees paid when reserving the gig are excluded from completion costs. Missing legacy values are not treated as zero.</p>
      <p className="text-xs text-muted-foreground">Ticket price: {renderMetricValue(experience.gig.ticketPrice, money)}.</p>
    </div>;
  }
  const tickets = metricValue(f.ticketRevenue, 0);
  const merch = metricValue(f.merchRevenue, 0);
  const venue = metricValue(f.venueCost, 0);
  const crew = metricValue(f.crewCosts, 0);
  const equipment = metricValue(f.equipmentWearCost, 0);
  const otherRevenue = metricValue(f.totalRevenue, 0) - tickets - merch;
  const otherCosts = metricValue(f.totalCosts, 0) - venue - crew - equipment;
  const rows = [["Tickets (gross)", tickets], ["Merchandise", merch], ["City economy / other revenue", otherRevenue], ["Venue share", -venue], ["Crew / event staffing", -crew], ["Equipment / staging", -equipment], ["Insurance, merch costs & other", -otherCosts]];
  const hasSettlement = f.bandPayout?.status === 'available';
  return <div className="space-y-2">
    {rows.map(([label, value]) => <div key={label as string} className="flex justify-between rounded bg-muted/40 p-2"><span>{label}</span><span className={(value as number) < 0 ? "text-destructive" : "text-green-600"}>{money(value as number)}</span></div>)}
    <div className="flex justify-between border-t pt-2 font-bold"><span>Profit before tax</span><span>{money(metricValue(f.netProfit, 0))}</span></div>
    {hasSettlement && <>
      <div className="flex justify-between"><span>City income tax</span><span className="text-destructive">{money(-metricValue(f.cityIncomeTax!, 0))}</span></div>
      <div className="flex justify-between"><span>Record-label share</span><span className="text-destructive">{money(-metricValue(f.labelCut!, 0))}</span></div>
      <div className="flex justify-between border-t pt-2 font-bold"><span>Paid to band</span><span>{money(metricValue(f.bandPayout!, 0))}</span></div>
    </>}
    <p className="text-xs text-muted-foreground">Ticket price: {money(ticketPrice)}. Booking fees paid when reserving the gig are excluded from these completion costs. Insurance is included in total costs.</p>
  </div>;
}
function TechnicalBreakdown({ experience, chemistryLevel, chemistryMoments }: { experience: GigExperienceDTO; chemistryLevel: number; chemistryMoments?: ChemistryMoment[] | null }) {
  const a = experience.analysis;
  const equipmentAvailable = a.equipmentQuality.status === "available";
  const crewAvailable = a.crewSkill.status === "available";
  const liveSetup = equipmentAvailable && crewAvailable
    ? calculateLiveSetup({
        equipmentQuality: metricValue(a.equipmentQuality, 0),
        crewSkill: metricValue(a.crewSkill, 0),
        venueCapacity: experience.gig.venue.capacity,
      })
    : null;
  const factors = [
    ["Chemistry", metricValue(a.bandChemistry, chemistryLevel)],
    ["Member skills", metricValue(a.memberSkills, 0)],
  ] as const;

  return <div className="grid gap-3 sm:grid-cols-2">
    <div className="rounded-lg border bg-muted/30 p-4 sm:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Live Setup</p>
          <p className="text-xs text-muted-foreground">Band Equipment 60% · Show Crew 40% · 20% of the core song-performance weighting.</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold">{liveSetup ? `${liveSetup.score}/100` : "Not recorded"}</p>
          {liveSetup && <p className="text-xs text-muted-foreground">{liveSetup.rating}</p>}
        </div>
      </div>
      {liveSetup && <>
        <Progress value={liveSetup.score} className="mt-3" />
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded bg-background/70 p-2"><span className="text-muted-foreground">Band Equipment:</span> <span className="font-medium">{liveSetup.equipmentScore}/100</span></div>
          <div className="rounded bg-background/70 p-2"><span className="text-muted-foreground">Show Crew:</span> <span className="font-medium">{liveSetup.crewScore}/100</span></div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{liveSetup.venueTarget.label} venue target: {liveSetup.venueTarget.target}/100. {liveSetup.recommendation}</p>
      </>}
    </div>
    {factors.map(([label, value]) => <div key={label}><div className="flex justify-between text-sm"><span>{label}</span><span>{Number(value).toFixed(1)}/100</span></div><Progress value={Number(value)} /></div>)}
    <p className="text-sm text-muted-foreground sm:col-span-2">Personal Gear is reflected through the relevant performer skill rather than being counted again in Live Setup. Touring, merch, security and wardrobe crew do not inflate the Show Crew score. Venue modifiers, audience modifiers, random events, stage behavior, gear effects, and chemistry moments remain secondary detail. {chemistryMoments?.length ? `${chemistryMoments.length} chemistry moments recorded.` : "No chemistry moments recorded."}</p>
  </div>;
}
function EmptyState({ title, body }: { title: string; body: string }) { return <Card><CardContent className="flex gap-3 p-4"><CalendarClock className="h-5 w-5 text-muted-foreground" /><div><h2 className="font-semibold">{title}</h2><p className="text-sm text-muted-foreground">{body}</p></div></CardContent></Card>; }

function legacyToExperience(outcome: LegacyOutcome | null, venueName: string, venueCapacity: number, songs: Array<{ id: string; title: string }>, merchItemsSold: number, chemistryChange: number, stageBehaviorUsed?: string | null): GigExperienceDTO | null { if (!outcome) return null; const songRows = outcome.gig_song_performances ?? []; return { schemaVersion: 1, gig: { id: "legacy", bandId: null, status: "completed", scheduledDate: "", startedAt: null, completedAt: null, ticketPrice: { status: "available", value: 20, source: "legacy" }, venue: { id: null, name: venueName, location: null, capacity: venueCapacity } }, headline: { overallRating: { status: "available", value: outcome.overall_rating, source: "legacy" }, performanceGrade: { status: "legacy_missing", reason: "Legacy report has no stored grade" }, verdict: outcome.overall_rating >= 20 ? "A memorable show" : outcome.overall_rating >= 13 ? "A solid performance" : "A difficult night", attendance: { status: "available", value: outcome.actual_attendance, source: "legacy" }, capacity: { status: "available", value: venueCapacity, source: "legacy" }, netProfit: { status: "available", value: outcome.net_profit, source: "legacy" }, fameGained: { status: "available", value: outcome.fame_gained, source: "legacy" }, fansGained: { status: "legacy_missing", reason: "Legacy report has no fan total" }, bestSongTitle: { status: "legacy_missing", reason: "Derived from song rows when present" } }, songs: songRows.map((r) => ({ id: `${r.song_id}-${r.position}`, songId: r.song_id, position: r.position, title: songs.find((s) => s.id === r.song_id)?.title ?? r.song_title ?? r.performance_item_name ?? "Unknown song", performanceScore: { status: "available", value: r.performance_score, source: "legacy" }, crowdResponse: { status: "available", value: r.crowd_response, source: "legacy" }, contributions: { songQuality: { status: "available", value: r.song_quality_contrib, source: "legacy" }, rehearsal: { status: "available", value: r.rehearsal_contrib, source: "legacy" }, chemistry: { status: "available", value: r.chemistry_contrib, source: "legacy" }, equipment: { status: "available", value: r.equipment_contrib, source: "legacy" }, crew: { status: "available", value: r.crew_contrib, source: "legacy" }, memberSkill: { status: "available", value: r.member_skill_contrib, source: "legacy" } } })), performers: [], finances: { ticketRevenue: { status: "available", value: outcome.ticket_revenue, source: "legacy" }, merchRevenue: { status: "available", value: outcome.merch_sales, source: "legacy" }, totalRevenue: { status: "available", value: outcome.total_revenue, source: "legacy" }, crewCosts: { status: "available", value: outcome.crew_costs, source: "legacy" }, equipmentWearCost: { status: "available", value: outcome.equipment_wear_cost, source: "legacy" }, venueCost: { status: "legacy_missing", reason: "Not stored separately" }, totalCosts: { status: "available", value: outcome.crew_costs + outcome.equipment_wear_cost, source: "legacy" }, netProfit: { status: "available", value: outcome.net_profit, source: "legacy" }, merchItemsSold: { status: "available", value: merchItemsSold || outcome.merch_items_sold || 0, source: "legacy" } }, progression: { fameGained: { status: "available", value: outcome.fame_gained, source: "legacy" }, chemistryChange: { status: "available", value: chemistryChange || outcome.chemistry_impact, source: "legacy" }, totalXpAwarded: { status: "legacy_missing", reason: "Not provided" }, fansGained: { status: "legacy_missing", reason: "Not provided" }, fanConversions: { status: "legacy_missing", reason: "Not provided" } }, analysis: { equipmentQuality: { status: "available", value: outcome.equipment_quality_avg ?? 0, source: "legacy" }, crewSkill: { status: "available", value: outcome.crew_skill_avg ?? 0, source: "legacy" }, bandChemistry: { status: "available", value: outcome.band_chemistry_level ?? 0, source: "legacy" }, memberSkills: { status: "available", value: outcome.member_skill_avg ?? 0, source: "legacy" }, crowdEnergyPeak: { status: "legacy_missing", reason: "Not stored" }, stageBehaviorUsed: stageBehaviorUsed ? { status: "available", value: stageBehaviorUsed, source: "legacy" } : { status: "not_applicable", reason: "No behavior recorded" }, gearEffects: null, warnings: songRows.length ? [] : ["Legacy or incomplete report: no song rows available."] }, postConsequences: legacyPostConsequences, lessons: { worked: [], heldBack: [], recommendations: [] }, viewer: { ready: true, outcomeId: null, resultReadyAt: null, replayAvailable: false } }; }
