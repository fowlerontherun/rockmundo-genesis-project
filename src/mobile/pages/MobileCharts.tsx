import { ArrowDown, ArrowLeft, ArrowUp, BarChart3, Minus, RefreshCw, Sparkles } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { countryData } from "@/data/countryData";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { useMobileBandSnapshot } from "../band/useMobileBandSnapshot";
import { WORLDWIDE_CHART_SCOPE, chartTrendText, chartWeeksText, groupChartPlacements, songChartRankings } from "../charts/mobileCharts";
import { useMobileChartPositions } from "../charts/useMobileChartPositions";

const COUNTRIES = Object.keys(countryData).sort();

function TrendIcon({ trend }: { trend: string | null }) {
  if (trend === "up") return <ArrowUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden />;
  if (trend === "down") return <ArrowDown className="h-3.5 w-3.5 text-destructive" aria-hidden />;
  if (trend === "new") return <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />;
  return <Minus className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />;
}

export default function MobileCharts() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requested = params.get("country");
  const scope = requested && COUNTRIES.includes(requested) ? requested : WORLDWIDE_CHART_SCOPE;
  const scopeName = scope === WORLDWIDE_CHART_SCOPE ? "Worldwide" : scope;
  const { profileId, isProfileLoading, profileError, bands, selectedBand, setPreferredBandId, membership } = useMobileBandSnapshot();
  const charts = useMobileChartPositions(selectedBand?.id ?? null, scope);
  const view = params.get("view") === "charts" ? "charts" : "songs";
  const rankings = songChartRankings(charts.data?.rows ?? [], charts.data?.titles ?? {});
  const summary = groupChartPlacements(charts.data?.rows ?? [], charts.data?.titles ?? {});
  const chartDate = charts.data?.chartDate
    ? new Date(`${charts.data.chartDate}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;
  const chooseScope = (value: string) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (value === WORLDWIDE_CHART_SCOPE) next.delete("country"); else next.set("country", value);
    return next;
  }, { replace: true });

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Chart positions" description="Where your band's songs sit in the latest published charts." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh chart positions" disabled={!selectedBand || charts.isFetching} onClick={() => void charts.refetch()}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : profileError ?
      <MobileErrorState message="Your active character could not be loaded. Try again from the mobile home screen." /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character to see their band's chart positions here." /></MobileSectionCard> : membership.isLoading ? <SkeletonCard /> : membership.isError ?
      <MobileErrorState message="Your band memberships could not be loaded. Try again before assuming you have no band." onRetry={() => void membership.refetch()} /> : !selectedBand ?
      <MobileSectionCard title="No active band membership"><EmptyState title="No band to show" message="Join or create a band in the desktop game, then return here to follow its songs in the charts." /></MobileSectionCard> : <>
      <MobileSectionCard title={selectedBand.name} subtitle={chartDate ? `${scopeName} charts · latest update ${chartDate}.` : `${scopeName} charts.`}>
        <div className="space-y-2">
          {bands.length > 1 && <label className="block space-y-1 text-xs font-medium">Choose band
            <select className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" value={selectedBand.id} onChange={(event) => setPreferredBandId(event.target.value)}>
              {bands.map((band) => <option key={band.id} value={band.id}>{band.name}</option>)}
            </select>
          </label>}
          <label className="block space-y-1 text-xs font-medium">Chart region
            <select className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" value={scope} onChange={(event) => chooseScope(event.target.value)}>
              <option value={WORLDWIDE_CHART_SCOPE}>Worldwide</option>
              {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
            </select>
          </label>
          {charts.isSuccess && <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-lg font-bold tabular-nums">{summary.bestRank === null ? "—" : `#${summary.bestRank}`}</p><p className="text-[11px] text-muted-foreground">Best position</p></div>
            <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-lg font-bold tabular-nums">{summary.chartingSongs}</p><p className="text-[11px] text-muted-foreground">{summary.chartingSongs === 1 ? "Song charting" : "Songs charting"}</p></div>
          </div>}
        </div>
      </MobileSectionCard>

      <div className="grid grid-cols-2 gap-2" aria-label="Chart layout">
        {([['songs', 'By song'], ['charts', 'By chart']] as const).map(([value, label]) => <Button key={value} className="min-h-11" variant={view === value ? "default" : "outline"} aria-pressed={view === value} onClick={() => setParams((previous) => { const next = new URLSearchParams(previous); next.set("view", value); return next; })}>{label}</Button>)}
      </div>
      {charts.isLoading ? <SkeletonCard lines={4} /> : charts.isError ?
        <MobileErrorState message="Chart positions could not be loaded. Try again before assuming your songs have dropped out." onRetry={() => void charts.refetch()} /> : !charts.data?.songCount ?
        <EmptyState icon={<BarChart3 className="h-6 w-6" />} title="No songs yet" message="Once your band has songs, their chart positions will appear here." /> : view === "songs" ?
        <MobileSectionCard title="Every song’s rankings" subtitle={`${scopeName} · ${rankings.length} songs. A dash means not charting, not a zero rank.`}>
          <ul className="space-y-3" aria-label="Song rankings">{rankings.map((song) => <li key={song.songId} className="rounded-xl border p-3">
            <p className="mb-2 text-sm font-semibold [overflow-wrap:anywhere]">{song.title}</p>
            <dl className="grid grid-cols-2 gap-2">{song.charts.map((chart) => <div key={chart.type} className="min-w-0 rounded-lg bg-muted/40 p-2">
              <dt className="text-[11px] text-muted-foreground">{chart.label}</dt>
              <dd className="text-lg font-bold tabular-nums text-primary">{chart.placement ? `#${chart.placement.rank}` : "—"}</dd>
              <p className="text-[11px] text-muted-foreground">{chart.placement ? chartTrendText(chart.placement.trend, chart.placement.trendChange) : charts.data?.chartDates?.[chart.type] ? "Not charting" : "Not published"}</p>
              {chart.placement && <p className="text-[11px] text-muted-foreground">{chartWeeksText(chart.placement.weeks)}</p>}
              {charts.data?.chartDates?.[chart.type] && <p className="text-[10px] text-muted-foreground">Published {charts.data.chartDates[chart.type]}</p>}
            </div>)}</dl>
          </li>)}</ul>
        </MobileSectionCard> : !summary.groups.length ?
        <EmptyState icon={<BarChart3 className="h-6 w-6" />} title="Not charting here right now" message={chartDate ? `None of your band's songs are in the ${scopeName} charts · latest update ${chartDate}. Try another region.` : `No ${scopeName} chart has been published yet.`} /> :
        summary.groups.map((group) => <MobileSectionCard key={group.type} title={group.label} subtitle={`${group.placements.length} ${group.placements.length === 1 ? "song" : "songs"} charting · published ${charts.data?.chartDates?.[group.type] ?? "date unavailable"}`}>
          <ol className="space-y-2" aria-label={`${group.label} positions`}>{group.placements.map((placement) => {
            const weeks = chartWeeksText(placement.weeks);
            return <li key={placement.songId} className="flex items-center gap-3 rounded-xl border p-3">
              <span className="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 px-1 text-sm font-bold tabular-nums text-primary">#{placement.rank}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold [overflow-wrap:anywhere]">{placement.title}</p>
                <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"><TrendIcon trend={placement.trend} />{chartTrendText(placement.trend, placement.trendChange)}{weeks ? ` · ${weeks}` : ""}</p>
              </div>
              {placement.rank === 1 && <MobileStatusBadge tone="success">No. 1</MobileStatusBadge>}
            </li>;
          })}</ol>
        </MobileSectionCard>)}
    </>}
    <p className="px-2 text-xs text-muted-foreground">Shows the overall, streaming, record sales and radio charts. Full charts for every format are in the desktop game.</p>
  </MobilePageShell>;
}
