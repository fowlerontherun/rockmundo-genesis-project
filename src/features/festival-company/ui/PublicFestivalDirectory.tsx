import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { formatFestivalEditionDate } from "./festivalPublicDisplay";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BadgeCheck, CalendarDays, MapPin, Music2, Search, Sparkles, Ticket } from "lucide-react";
import { festivalRoutes } from "@/features/festivals/routes";
import { useAuth } from "@/hooks/use-auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FestivalModeRewards } from "../attendance/FestivalModeRewards";
import { useMyFestivalAttendance } from "../attendance/useFestivalAttendance";
import { usePublicFestivalDirectory } from "../application/useFestivalLaunch";
import { formatFestivalLaunchMoney } from "../domain/festivalLaunch";
import { FestivalBrandArtwork } from "./FestivalBrandArtwork";
import { Input } from "@/components/ui/input";
import {
  DIRECTORY_FILTERS,
  festivalSaleLabel,
  filterDirectoryFestivals,
  type DirectoryFilter,
} from "@/features/festivals/guidance/festivalGuidance";

const filterLabels: Record<DirectoryFilter, string> = {
  all: "All",
  on_sale: "Tickets on sale",
  mine: "My festivals",
};

const attendanceLabel = (status: string) => {
  switch (status) {
    case "attending":
      return "At Festival now";
    case "ready_to_check_in":
      return "Ready to check in";
    case "ticketed":
      return "Ticket booked";
    case "completed":
      return "Attended";
    case "left_early":
      return "Attendance ended";
    default:
      return status.replaceAll("_", " ");
  }
};

const hasFestivalStory = (status: string) => ["completed", "left_early"].includes(status);

export default function PublicFestivalDirectory() {
  const { user } = useAuth();
  const { data = [], isLoading, isError, refetch: retryDirectory } = usePublicFestivalDirectory();
  const { data: attendance = [], isError: attendanceError, refetch: retryAttendance } = useMyFestivalAttendance(Boolean(user));
  const [storyAttendanceId, setStoryAttendanceId] = useState<string | null>(null);

  const activeAttendance = useMemo(
    () =>
      (attendanceError ? [] : attendance)
        .filter((item) => !["cancelled", "refunded"].includes(item.status))
        .sort((left, right) => {
          const priority = (status: string) => {
            if (status === "attending") return 0;
            if (["ready_to_check_in", "ticketed"].includes(status)) return 1;
            if (status === "completed") return 2;
            if (status === "left_early") return 3;
            return 4;
          };
          return priority(left.status) - priority(right.status);
        }),
    [attendance, attendanceError],
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const rawFilter = searchParams.get("show") as DirectoryFilter | null;
  const filter: DirectoryFilter = rawFilter && DIRECTORY_FILTERS.includes(rawFilter) ? rawFilter : "all";
  const setParam = (key: string, next: string) =>
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next) params.set(key, next); else params.delete(key);
      return params;
    }, { replace: true });
  const visibleFestivals = useMemo(
    () => filterDirectoryFestivals(data, {
      query: search,
      filter,
      myFestivalIds: new Set(activeAttendance.map((item) => item.festivalLaunchId)),
    }),
    [data, search, filter, activeAttendance],
  );
  const filtering = search.trim() !== "" || filter !== "all";

  const storyAttendance = activeAttendance.find((item) => item.id === storyAttendanceId) ?? null;

  return (
    <main className={uiV2Class ? `${uiV2Class} mx-auto max-w-7xl min-w-0 space-y-3 p-3 md:p-4` : "mx-auto max-w-7xl space-y-6 p-4 md:p-8"}>
      <header className={uiV2Class ? "relative isolate overflow-hidden rounded-lg border bg-slate-950 p-4 text-white md:p-5" : "rounded-3xl bg-gradient-to-br from-violet-950 via-slate-950 to-fuchsia-950 p-6 text-white md:p-8"}>
        {uiV2Class && <><ArtworkImage scene="festival" className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="100vw" /><span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/85 to-black/50" /></>}
        <Badge className="mb-3">World festivals</Badge>
        <h1 className={uiV2Class ? "text-2xl font-bold" : "text-4xl font-black tracking-tight md:text-6xl"}>Find your next Festival</h1>
        <p className="mt-3 max-w-2xl text-violet-100">
          Browse real company-run Festivals, see the line-up, buy an admission ticket and turn up as your active character.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link to="/festival-opportunities">
              <Music2 className="mr-2 h-4 w-4" /> Apply to perform
            </Link>
          </Button>
          <Button asChild variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white">
            <Link to="/festivals/history">Festival history</Link>
          </Button>
        </div>
      </header>

      {user && attendanceError ? <Card role="alert"><CardContent className="p-4 text-sm">Your festival attendance could not be loaded. <Button variant="outline" size="sm" onClick={() => void retryAttendance()}>Retry attendance</Button></CardContent></Card> : null}
      {user && activeAttendance.length > 0 ? (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BadgeCheck className="h-5 w-5" /> My Festivals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {activeAttendance.map((item) => {
                const storyAvailable = hasFestivalStory(item.status);
                const storyOpen = storyAttendanceId === item.id;
                return (
                  <div key={item.id} className="rounded-lg border bg-background p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="font-medium">{item.festivalName}</span>
                        <Badge variant="secondary" className="ml-2 capitalize">
                          {attendanceLabel(item.status)}
                        </Badge>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link to={festivalRoutes.publicCompany(item.festivalSlug)}>
                          {item.status === "attending" ? "Return to Festival" : "Festival details"}
                        </Link>
                      </Button>
                      {storyAvailable ? (
                        <Button
                          size="sm"
                          variant={storyOpen ? "secondary" : "default"}
                          onClick={() => setStoryAttendanceId(storyOpen ? null : item.id)}
                        >
                          <Sparkles className="mr-2 h-4 w-4" />
                          {storyOpen ? "Hide story" : "View my Festival story"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {storyAttendance ? (
        <section aria-label={`Festival story for ${storyAttendance.festivalName}`} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Permanent attendee recap</p>
              <h2 className="text-2xl font-bold">{storyAttendance.festivalName}</h2>
            </div>
            <Button variant="ghost" onClick={() => setStoryAttendanceId(null)}>Close story</Button>
          </div>
          <FestivalModeRewards attendance={storyAttendance} />
        </section>
      ) : null}

      {isLoading && <p role="status">Loading launched Festivals…</p>}
      {isError && (
        <div role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm">
          <p>The Festival directory is temporarily unavailable. Any previously shown availability may be outdated.</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => void retryDirectory()}>
            Retry festival directory
          </Button>
        </div>
      )}
      {!isLoading && !isError && data.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No public Festivals are currently on sale or announced.
          </CardContent>
        </Card>
      ) : null}

      {!isLoading && !isError && data.length > 0 ? (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search festivals"
              placeholder="Search by festival, city or act"
              className="h-11 pl-9"
              value={search}
              onChange={(event) => setParam("q", event.target.value)}
            />
          </div>
          <div role="group" aria-label="Show festivals" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {DIRECTORY_FILTERS.filter((option) => option !== "mine" || user).map((option) => (
              <Button
                key={option}
                size="sm"
                variant={filter === option ? "default" : "outline"}
                aria-pressed={filter === option}
                className="min-h-11 shrink-0"
                onClick={() => setParam("show", option === "all" ? "" : option)}
              >
                {filterLabels[option]}
              </Button>
            ))}
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {visibleFestivals.length} of {data.length} festival{data.length === 1 ? "" : "s"} · upcoming first
          </p>
        </div>
      ) : null}
      {!isLoading && !isError && data.length > 0 && visibleFestivals.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 py-8 text-center text-sm text-muted-foreground">
            <p>No festivals match {filtering ? "your search" : "right now"}.</p>
            <Button variant="outline" className="min-h-11" onClick={() => setSearchParams({}, { replace: true })}>Show all festivals</Button>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="Festival directory" className={uiV2Class ? "grid gap-2 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"}>
        {!isLoading && !isError && visibleFestivals.map((festival) => {
          const availableAdmission = festival.ticketProducts.filter((product) => product.productClass === "admission" && product.availableQuantity > 0 && product.saleStatus === "tickets_on_sale" && festival.launchStatus === "tickets_on_sale");
          const admissionCurrencies = new Set(availableAdmission.map((product) => product.currency));
          // Minor amounts cannot be compared across different currencies.
          const lowest = admissionCurrencies.size <= 1
            ? availableAdmission.slice().sort((left, right) => left.totalMinor - right.totalMinor)[0]
            : undefined;
          const myAttendance = activeAttendance.find(
            (item) => item.festivalLaunchId === festival.id,
          );
          const days = Math.max(
            0,
            Math.ceil((Date.parse(festival.startsAt) - Date.now()) / 86_400_000),
          );
          const announcedArtists = Array.from(
            new Set((festival.lineup ?? []).map((entry) => entry.artistName).filter(Boolean)),
          );
          // Admission sell-outs must not be masked by unsold add-ons or VIP upgrades.
          const soldOut = festival.ticketSales && festival.ticketSales.admissionTicketAllocation > 0
            ? festival.ticketSales.admissionTicketsAvailable === 0
            : festival.soldOut;
          const lineupPreview = announcedArtists.slice(0, 3);
          const remainingArtists = Math.max(0, announcedArtists.length - lineupPreview.length);

          return (
            <Link
              key={festival.id}
              to={festivalRoutes.publicCompany(festival.slug)}
              className="group rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <Card className={uiV2Class ? "rm-game-panel h-full min-w-0 overflow-hidden group-hover:border-primary" : "h-full overflow-hidden transition group-hover:-translate-y-1 group-hover:border-primary"}>
                <FestivalBrandArtwork festival={festival} />
                <CardHeader className={uiV2Class ? "p-3 pb-1" : "pb-3"}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle>{festival.name}</CardTitle>
                      {festival.tagline ? (
                        <p className="mt-1 text-sm text-muted-foreground">{festival.tagline}</p>
                      ) : null}
                    </div>
                    <Badge variant={soldOut ? "destructive" : "secondary"}>
                      {festivalSaleLabel(festival.launchStatus, soldOut)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className={uiV2Class ? "space-y-2 p-3 pt-0 text-sm" : "space-y-2 text-sm"}>
                  {myAttendance ? (
                    <div className="mb-3 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2">
                      <span className="font-medium">{attendanceLabel(myAttendance.status)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {hasFestivalStory(myAttendance.status)
                          ? "Your permanent Festival story is available in My Festivals above."
                          : "Open the Festival for tickets, check-in and your attendee experience."}
                      </span>
                    </div>
                  ) : null}
                  <p className="flex items-center gap-2">
                    <MapPin size={16} /> {festival.city}, {festival.country}
                  </p>
                  <p className="flex items-center gap-2">
                    <CalendarDays size={16} />
                    {uiV2Class ? formatFestivalEditionDate(festival.startsAt, festival.timezone, {day:"numeric",month:"short",year:"numeric"}) : new Date(festival.startsAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    {days > 0 ? ` · ${days} day${days === 1 ? "" : "s"} to go` : ""}
                  </p>
                  {lineupPreview.length > 0 ? (
                    <div className="rounded-lg border bg-muted/30 p-2.5">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <Music2 size={14} /> Announced line-up
                      </p>
                      <p className="font-semibold">
                        {lineupPreview.join(" · ")}
                        {remainingArtists > 0 ? ` · +${remainingArtists} more` : ""}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Line-up announcements coming soon.</p>
                  )}
                  <p className="flex items-center gap-2 font-semibold">
                    <Ticket size={16} />
                    {lowest
                      ? `From ${formatFestivalLaunchMoney(lowest.totalMinor, lowest.currency)}`
                      : soldOut
                        ? "Admission sold out"
                        : admissionCurrencies.size > 1 ? "See ticket prices in each currency"
                        : "Sales opening soon"}
                  </p>
                  {festival.ticketSales && (
                    <p className="flex items-center gap-2 text-sm font-medium">
                      <Ticket size={16} />
                      {festival.ticketSales.admissionTicketsSold.toLocaleString("en-GB")} tickets sold · {festival.ticketSales.admissionTicketsAvailable.toLocaleString("en-GB")} available
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {announcedArtists.length} announced act{announcedArtists.length === 1 ? "" : "s"} · {festival.stages.length} stage{festival.stages.length === 1 ? "" : "s"}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
