import "@/components/fm/ui-v2.css";
import { useQuery } from "@tanstack/react-query";
import { uiV2Class } from "@/config/uiV2";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { festivalRoutes } from "@/features/festivals/routes";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Award, BarChart3, History, Radio, Trophy } from "lucide-react";
import { festivalLegacyService } from "@/features/festivals/legacy/service";
import { formatMinorMoney } from "@/features/festivals/legacy/model";
import type {
  FestivalAward,
  FestivalHallOfFameEntry,
  FestivalLegacyFilter,
  FestivalRecord,
  FestivalResult,
  FestivalResultDetail,
  FestivalStatistics,
} from "@/features/festivals/legacy/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const links = [
  ["Results", "/festivals/results"],
  ["History", "/festivals/history"],
  ["Awards", "/festivals/awards"],
  ["Hall of Fame", "/festivals/hall-of-fame"],
  ["World records", "/festivals/records"],
  ["Statistics", "/festivals/statistics"],
];
const money = formatMinorMoney;
const title: Record<string, string> = {
  results: "Published results",
  history: "Historical archive",
  awards: "Festival awards",
  "hall-of-fame": "Hall of Fame",
  records: "World records",
  statistics: "Festival statistics",
};

type Entry =
  FestivalResult | FestivalAward | FestivalRecord | FestivalHallOfFameEntry;
type Archive = {
  items: Entry[];
  detail?: FestivalResultDetail | null;
  statistics?: FestivalStatistics;
};
const pageSize = 24;
const fields = {
  country: "Country",
  city: "City",
  festivalType: "Festival type",
  genre: "Genre",
};

async function loadArchive(
  section: string,
  resultId: string | undefined,
  filter: FestivalLegacyFilter,
): Promise<Archive> {
  if (resultId)
    return { items: [], detail: await festivalLegacyService.detail(resultId) };
  switch (section) {
    case "awards":
      return { items: await festivalLegacyService.awards(filter.year) };
    case "records":
      return { items: await festivalLegacyService.records() };
    case "hall-of-fame":
      return { items: await festivalLegacyService.hallOfFame() };
    case "statistics":
      return {
        items: [],
        statistics: await festivalLegacyService.statistics(filter),
      };
    default:
      return festivalLegacyService[
        section === "history" ? "history" : "results"
      ](filter);
  }
}

export default function FestivalLegacyPage() {
  const { pathname, search } = useLocation();
  const { resultId } = useParams();
  const section = pathname.split("/")[2] ?? "results";
  const [params, setParams] = useSearchParams();
  const paged = !resultId && ["results", "history"].includes(section);
  const searchable = paged || section === "statistics";
  const year = params.get("year");
  const page = Number(params.get("page"));
  const current =
    paged &&
    Number.isInteger(page) &&
    page > 0 &&
    page <= Math.floor(2147483647 / pageSize)
      ? page
      : 1;
  const filter: FestivalLegacyFilter = {
    year:
      (searchable || section === "awards") && year && /^\d{4}$/.test(year)
        ? Number(year)
        : undefined,
    limit: pageSize,
    offset: (current - 1) * pageSize,
  };
  if (searchable)
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      filter[key] = params.get(key)?.trim() || undefined;
    }
  const query = useQuery({
    queryKey: ["festival-archive", section, resultId, filter],
    queryFn: () => loadArchive(section, resultId, filter),
    staleTime: 60_000,
    retry: false,
  });
  const { items = [], detail, statistics } = query.data ?? {};
  const heading = resultId
    ? (detail?.festivalName ?? "Festival result")
    : title[section];
  const back =
    links.find(
      ([, href]) => href === "/festivals/" + params.get("from"),
    )?.[1] ?? "/festivals/results";
  const previous = new URLSearchParams(params);
  previous.delete("from");
  const backTo = back + (previous.size ? "?" + previous : "");
  const changePage = (n: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(n));
    setParams(next);
  };
  return (
    <main
      className={
        (uiV2Class ?? "") +
        " container mx-auto min-w-0 space-y-4 break-words px-3 py-4 md:px-6"
      }
    >
      {uiV2Class ? (
        <PageHeader
          icon={Trophy}
          title={heading}
          backTo={resultId ? backTo : festivalRoutes.publicDirectory()}
          backLabel={resultId ? "Back to archive" : "Festival directory"}
        />
      ) : (
        <header className="rounded-xl bg-gradient-to-r from-purple-950 to-slate-950 p-6 text-white md:p-8">
          <h1 className="flex items-center gap-3 text-2xl font-bold md:text-3xl">
            <Trophy aria-hidden />
            {heading}
          </h1>
          <p className="mt-2 text-slate-300">
            Published festival results, awards and records.
          </p>
        </header>
      )}
      {!resultId && (
        <nav
          className="flex flex-wrap gap-2"
          aria-label="Festival archive sections"
        >
          {links.map(([label, href]) => (
            <Button
              key={href}
              asChild
              size="sm"
              variant={pathname === href ? "default" : "outline"}
            >
              <Link
                aria-current={pathname === href ? "page" : undefined}
                to={href}
              >
                {label}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {resultId && !uiV2Class && (
        <Button asChild variant="outline">
          <Link to={backTo}>Back to archive</Link>
        </Button>
      )}
      {(searchable || section === "awards") && (
        <form
          key={pathname + search}
          aria-label="Archive filters"
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = new URLSearchParams();
            new FormData(event.currentTarget).forEach((value, key) => {
              const text = String(value).trim();
              if (text) next.set(key, text);
            });
            setParams(next);
          }}
        >
          <label className="grid grow gap-1 text-sm">
            Year
            <Input
              type="number"
              name="year"
              min={1000}
              max={9999}
              defaultValue={filter.year}
            />
          </label>
          {searchable &&
            Object.entries(fields).map(([key, label]) => (
              <label
                className="grid min-w-0 flex-1 basis-32 gap-1 text-sm"
                key={key}
              >
                {label}
                <Input name={key} defaultValue={params.get(key) ?? ""} />
              </label>
            ))}
          <Button type="submit">Apply</Button>
          <Button
            type="button"
            variant="outline"
            onClick={(e) => {
              e.currentTarget.form?.reset();
              setParams({});
            }}
          >
            Clear
          </Button>
        </form>
      )}
      {query.isLoading ? (
        <p role="status">Loading festival archive…</p>
      ) : query.isError ? (
        <Card role="alert">
          <CardContent className="space-y-3 py-6">
            <p>Festival archive temporarily unavailable.</p>
            <Button onClick={() => query.refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : detail ? (
        <Detail value={detail} />
      ) : statistics ? (
        <Statistics value={statistics} />
      ) : !items.length ? (
        uiV2Class ? (
          <EmptyState
            icon={History}
            title="No published results for this view"
          />
        ) : (
          <Empty />
        )
      ) : (
        <section
          aria-label={title[section]}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
        >
          {items.map((item) => (
            <LegacyCard key={item.id} item={item} section={section} />
          ))}
        </section>
      )}
      {paged &&
        !query.isLoading &&
        (current > 1 || items.length >= pageSize) && (
          <nav
            className="flex items-center justify-center gap-2"
            aria-label="Results pages"
          >
            <Button
              variant="outline"
              disabled={current === 1}
              onClick={() => changePage(current - 1)}
            >
              Previous
            </Button>
            <span>Page {current}</span>
            <Button
              variant="outline"
              disabled={items.length < pageSize}
              onClick={() => changePage(current + 1)}
            >
              Next
            </Button>
          </nav>
        )}
    </main>
  );
}

function Empty() {
  return (
    <Card>
      <CardContent className="py-12 text-center text-muted-foreground">
        No published results for this view.
      </CardContent>
    </Card>
  );
}

function recordValue(item: FestivalRecord) {
  if (item.valueType === "minor_money") {
    const minor = item.valueText.replace(/\.0+$/, "");
    return item.currencyCode && /^-?\d+$/.test(minor)
      ? money(minor, item.currencyCode)
      : "Amount unavailable";
  }
  const [whole, fraction] = item.valueText.split(".");
  return (
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    (fraction ? "." + fraction : "") +
    " " +
    item.unit
  );
}

function LegacyCard({ item, section }: { item: Entry; section: string }) {
  const { search } = useLocation();
  const origin = new URLSearchParams(search);
  origin.set("from", section);
  const resultId = "festivalName" in item ? item.id : item.festivalResultId;
  const Icon =
    "winnerName" in item ? Award : "holderName" in item ? Radio : History;
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="shrink-0" aria-hidden />
          <span className="min-w-0">
            {"winnerName" in item
              ? item.winnerName
              : "holderName" in item
                ? item.holderName
                : item.festivalName}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 tabular-nums">
        {"category" in item && (
          <Badge className="whitespace-normal">
            {item.category.replaceAll("_", " ")}
          </Badge>
        )}
        {"winnerName" in item ? (
          <>
            <p>{item.citation}</p>
            <p>
              {item.seasonYear} · Score {item.score.toFixed(1)}
            </p>
          </>
        ) : "holderName" in item ? (
          <>
            <p className="text-2xl font-semibold">{recordValue(item)}</p>
            <p>Set in {item.achievedYear}</p>
          </>
        ) : (
          <>
            {"rank" in item && (
              <Badge>
                Rank {item.rank} · Legacy score {item.legacyScore}
              </Badge>
            )}
            <p>
              {item.city}, {item.country} · {item.editionYear}
            </p>
            <p className="text-2xl font-semibold">{item.overallRating}/100</p>
            <p>
              {item.attendance.toLocaleString("en-GB")} attended ·{" "}
              {item.sellOutPercentage.toFixed(1)}% capacity ·{" "}
              {item.soldOut ? "Sold out" : "Did not sell out"}
            </p>
            <p>{money(item.profitLossMinor, item.currencyCode)} profit/loss</p>
          </>
        )}
        {resultId && (
          <Button asChild variant="outline">
            <Link
              to={{
                pathname: "/festivals/results/" + resultId,
                search: origin.toString(),
              }}
            >
              View full result
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
function Detail({ value: r }: { value: FestivalResultDetail }) {
  return (
    <article className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Edition outcome</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p>
              {r.city}, {r.country} · {r.editionYear}
            </p>
            <p>
              {r.attendance.toLocaleString("en-GB")} total ·{" "}
              {r.peakAttendance.toLocaleString("en-GB")} peak ·{" "}
              {r.siteCapacity.toLocaleString("en-GB")} capacity
            </p>
            <p>{money(r.revenueMinor, r.currencyCode)} revenue</p>
            <p>{money(r.profitLossMinor, r.currencyCode)} profit/loss</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Review evidence</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-2">
              {Object.entries(r.review)
                .filter(([, v]) => typeof v === "number")
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="capitalize text-muted-foreground">
                      {k.replaceAll("_", " ")}
                    </dt>
                    <dd className="font-semibold">{String(v)}/100</dd>
                  </div>
                ))}
            </dl>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Archive detail</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <p>
            {r.performanceCount} performances · largest crowd{" "}
            {r.largestPerformanceCrowd.toLocaleString("en-GB")}
          </p>
          <p>
            Incidents:{" "}
            {Object.entries(r.incidentSummary)
              .map(([k, v]) => `${k} ${v}`)
              .join(", ") || "none"}
          </p>
          <p>
            {r.awards.length} awards · {r.recordsHeld.length} records held
          </p>
          <p>{r.publicationStories.length} public stories</p>
        </CardContent>
      </Card>
    </article>
  );
}
function Statistics({ value: s }: { value: FestivalStatistics }) {
  return (
    <section aria-label="Festival statistics" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Editions", s.editions],
          ["Attendance", s.attendance.toLocaleString("en-GB")],
          ["Average rating", `${s.averageRating}/100`],
          ["Sell-outs", s.sellOuts],
        ].map(([k, v]) => (
          <Card key={k}>
            <CardContent className="py-6">
              <BarChart3 aria-hidden />
              <p className="text-sm text-muted-foreground">{k}</p>
              <p className="text-2xl font-bold">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {s.moneyByCurrency.map((m) => (
          <Card key={m.currencyCode}>
            <CardContent className="py-4">
              <p className="font-semibold">{m.currencyCode}</p>
              <p>{money(m.revenueMinor, m.currencyCode)} revenue</p>
              <p>{money(m.profitLossMinor, m.currencyCode)} profit/loss</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left">
          <caption className="sr-only">Statistics grouped by Festival</caption>
          <thead>
            <tr>
              <th scope="col">Festival</th>
              <th scope="col">Editions</th>
              <th scope="col">Attendance</th>
              <th scope="col">Rating</th>
            </tr>
          </thead>
          <tbody>
            {s.groups.map((g) => (
              <tr key={g.label} className="border-t">
                <th scope="row" className="py-2">
                  {g.label}
                </th>
                <td>{g.editions}</td>
                <td>{g.attendance.toLocaleString("en-GB")}</td>
                <td>{g.averageRating}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
