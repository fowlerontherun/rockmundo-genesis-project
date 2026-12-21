import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { FestivalWorkspaceBanner } from "@/features/festivals/ui/FestivalWorkspaceBanner";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { festivalCompanySetupQueryKey } from "@/features/festival-company/application/useFestivalCompanySetup";
import { getFestivalCompanySetup } from "@/features/festival-company/data/festivalCompanyRepository";
import { FestivalCompanyEligibilityCard } from "@/features/festival-company/ui/FestivalCompanyEligibilityCard";
import { FestivalConfigurationWizard } from "@/features/festival-company/ui/FestivalConfigurationWizard";
import { FestivalUpgradeWorkspace } from "@/features/festival-company/upgrades/FestivalUpgradeWorkspace";
import { getFestivalCompanyUpgrades } from "@/features/festival-company/upgrades/repository";
import { FestivalCompanyEditionsPage } from "@/features/festivals/editions/FestivalCompanyEditionsPage";
import {
  festivalCompanyEditionsQueryKey,
  getFestivalCompanyEditions,
} from "@/features/festivals/editions/repository";
import { FestivalLiveControlRoom } from "@/features/festivals/runtime/FestivalLiveControlRoom";
import { settlementRepository } from "@/features/festivals/settlement/repository";
import { usePublicFestival } from "@/features/festival-company/application/useFestivalLaunch";
import PublicFestivalPage from "@/features/festival-company/ui/PublicFestivalPage";
import { resolveOwnerFestivalIdentifier, resolvePublicFestivalIdentifier } from "../resolver";
import { festivalRoutes } from "../routes";
import {
  FestivalEditionApplications,
  FestivalEditionFinance,
  FestivalEditionHistory,
  FestivalEditionOverview,
} from "./FestivalEditionSections";
import { FestivalOwnerNavigation } from "./FestivalOwnerNavigation";
import { currentFestivalEdition } from "../editions/editionViews";
import { FestivalOwnerNextStep } from "../guidance/FestivalOwnerNextStep";

export function FestivalFoundingPage() {
  return (
    <main className={uiV2Class ? `${uiV2Class} mx-auto max-w-3xl min-w-0 space-y-3 p-3` : "mx-auto max-w-3xl space-y-5 p-6"}>
      {uiV2Class && <FestivalWorkspaceBanner eyebrow="Founding" title="Build your festival brand" description="Create a company-owned annual event. Existing eligibility and funding checks apply." />}
      <h1 className={uiV2Class ? "text-xl font-bold" : "text-3xl font-bold"}>Found a Festival company</h1>
      <p>
        Start a company-owned annual Festival brand. Eligibility, limits,
        authority, funds and price are verified by the server.
      </p>
      <FestivalCompanyEligibilityCard />
    </main>
  );
}

export function FestivalCompanyHome() {
  const { festivalCompanyId } = useParams();
  const { pathname } = useLocation();

  if (!festivalCompanyId) {
    return (
      <RouteState
        title="Festival company unavailable"
        body="The company route is missing its identifier."
      />
    );
  }

  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  if (normalizedPath === festivalRoutes.editions(festivalCompanyId)) {
    return <FestivalCompanyEditionsPage festivalCompanyId={festivalCompanyId} />;
  }

  return <FestivalCompanySummaryHome festivalCompanyId={festivalCompanyId} />;
}

function FestivalCompanySummaryHome({
  festivalCompanyId,
}: {
  festivalCompanyId: string;
}) {
  const setupQuery = useQuery({
    queryKey: festivalCompanySetupQueryKey(festivalCompanyId),
    queryFn: () => getFestivalCompanySetup(festivalCompanyId),
  });
  const upgradesQuery = useQuery({
    queryKey: ["festival-company-upgrades", festivalCompanyId],
    queryFn: () => getFestivalCompanyUpgrades(festivalCompanyId),
  });
  const editionsQuery = useQuery({
    queryKey: festivalCompanyEditionsQueryKey(festivalCompanyId),
    queryFn: () => getFestivalCompanyEditions(festivalCompanyId),
  });

  if (setupQuery.isLoading) {
    return (
      <main className="p-6" role="status">
        Loading Festival company…
      </main>
    );
  }

  if (setupQuery.error || !setupQuery.data) {
    return (
      <RouteState
        title="Festival company unavailable"
        body="The company was not found or you do not have management permission."
      />
    );
  }

  const festival = setupQuery.data;
  if (!festival.setupCompleted) {
    return <main className={uiV2Class ? `${uiV2Class} mx-auto max-w-4xl min-w-0 space-y-3 p-3` : "mx-auto max-w-4xl space-y-5 p-4 md:p-6"}>
      {uiV2Class && <FestivalWorkspaceBanner eyebrow="Founding" title="First annual edition" description="Configure the site and prepare your first festival. Sales stay closed until the existing checks are met." />}
      <Link className="text-sm underline" to={festivalRoutes.editions(festivalCompanyId)}>Annual Festivals</Link>
      <h1 className="text-3xl font-bold">Set up your Festival</h1>
      <p className="text-sm text-muted-foreground">Follow each step to create your first edition. Ticket sales stay closed until you are ready.</p>
      <FestivalConfigurationWizard festivalCompanyId={festivalCompanyId} />
    </main>;
  }
  const upgradeState = upgradesQuery.data;
  const licence = upgradeState?.licence.current ?? null;
  const nextLicence = upgradeState?.licence.next ?? null;
  const currentAnnualFestival = currentFestivalEdition(editionsQuery.data?.editions ?? []);
  const currencyCode = upgradeState?.currencyCode ?? "GBP";
  const reputation = upgradesQuery.isLoading
    ? "Loading…"
    : upgradeState
      ? upgradeState.licence.currentReputation.toLocaleString("en-GB")
      : "Unavailable";
  const licenceName = upgradesQuery.isLoading
    ? "Loading…"
    : licence?.name ?? "No active licence";

  return (
    <main className={uiV2Class ? `${uiV2Class} mx-auto max-w-6xl min-w-0 space-y-3 p-3` : "mx-auto max-w-6xl space-y-5 p-6"}>
      {uiV2Class && <FestivalWorkspaceBanner eyebrow="Company / Management" title={festival.publicName} description="Manage your annual event, licence and company operations." metrics={[{label:"Reputation",value:reputation},{label:"Licence",value:licenceName},{label:"Setup",value:festival.setupCompleted ? "Ready" : "Action required"}]} />}
      <header className={uiV2Class ? "sr-only" : "space-y-2"}>
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Company-owned Festival
        </p>
        <h1 className="text-3xl font-bold">{festival.publicName}</h1>
        <p className="max-w-3xl text-muted-foreground">
          Build the company, improve its eleven upgrade areas and run one
          simplified annual Festival. Detailed operational work is calculated by
          the game from your company level and high-impact choices.
        </p>
      </header>

      <FestivalOwnerNavigation
        festivalCompanyId={festivalCompanyId}
        currentEditionId={currentAnnualFestival?.festivalEditionId ?? null}
      />

      {editionsQuery.data ? (
        <FestivalOwnerNextStep
          festivalCompanyId={festivalCompanyId}
          edition={currentAnnualFestival}
          canPlanNext={editionsQuery.data.canPlanNext}
        />
      ) : null}

      <div className={uiV2Class ? "grid grid-cols-2 gap-2 lg:grid-cols-5" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-5"}>
        <Summary title="Company" value={festival.legalCompanyName} />
        <Summary
          title="Company balance"
          value={uiV2Class && !upgradeState?.currencyCode ? "Unavailable" : new Intl.NumberFormat("en-GB", {
            style: "currency",
            currency: currencyCode,
          }).format(festival.companyBalance)}
        />
        <Summary title="Reputation" value={reputation} />
        <Summary title="Festival licence" value={licenceName} />
        <Summary
          title="Festival setup"
          value={festival.setupCompleted ? "Ready" : "Action required"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Current annual Festival</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {editionsQuery.isLoading ? (
            <p role="status">Loading annual Festival…</p>
          ) : editionsQuery.isError ? (
            <p className="text-muted-foreground">
              The current annual Festival could not be loaded. Your company data
              is still available above.
            </p>
          ) : currentAnnualFestival ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <p>
                  <span className="block text-muted-foreground">Festival</span>
                  <strong>{currentAnnualFestival.name}</strong>
                </p>
                <p>
                  <span className="block text-muted-foreground">Game year</span>
                  <strong>{currentAnnualFestival.editionYear}</strong>
                </p>
                <p>
                  <span className="block text-muted-foreground">Status</span>
                  <strong className="capitalize">
                    {currentAnnualFestival.status.replaceAll("_", " ")}
                  </strong>
                </p>
                <p>
                  <span className="block text-muted-foreground">Readiness</span>
                  <strong>{currentAnnualFestival.readinessScore}%</strong>
                </p>
              </div>
              <p className="text-muted-foreground">
                {currentAnnualFestival.startsOn && currentAnnualFestival.endsOn
                  ? `${formatFestivalDate(currentAnnualFestival.startsOn)} – ${formatFestivalDate(
                      currentAnnualFestival.endsOn,
                    )}`
                  : "Dates have not been finalised yet."}
              </p>
              <Link
                className="font-medium underline"
                to={festivalRoutes.edition(
                  festival.festivalCompanyId,
                  currentAnnualFestival.festivalEditionId,
                )}
              >
                Continue Festival
              </Link>
            </>
          ) : (
            <>
              <p className="text-muted-foreground">
                No annual Festival is currently being planned for this company.
              </p>
              {festival.setupCompleted ? (
                <Link
                  className="font-medium underline"
                  to={festivalRoutes.editions(festival.festivalCompanyId)}
                >
                  {editionsQuery.data?.canPlanNext
                    ? "Plan next annual Festival"
                    : "View annual Festivals"}
                </Link>
              ) : (
                <p>Complete the initial company setup to unlock annual Festivals.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Licence progression</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {upgradesQuery.isLoading ? (
            <p role="status">Loading Festival licence…</p>
          ) : upgradesQuery.isError || !upgradeState ? (
            <p className="text-muted-foreground">
              Festival licence and reputation progression are temporarily
              unavailable.
            </p>
          ) : (
            <>
              <p>
                <strong>Current:</strong> {licence?.name ?? "No active licence"}
                {licence?.daysRemaining !== null &&
                licence?.daysRemaining !== undefined
                  ? ` · ${licence.daysRemaining} day(s) remaining`
                  : ""}
              </p>
              <p>
                <strong>Next:</strong>{" "}
                {nextLicence
                  ? `${nextLicence.name} · ${new Intl.NumberFormat("en-GB", {
                      style: "currency",
                      currency: currencyCode,
                    }).format(nextLicence.feeMinor / 100)}`
                  : upgradeState.licence.action === "renew"
                    ? "Renew the current licence"
                    : "Highest available licence reached"}
              </p>
              {nextLicence && !upgradeState.licence.canApply ? (
                <p className="text-muted-foreground">
                  Improve reputation and permanent Festival upgrades to unlock
                  the next licence tier.
                </p>
              ) : null}
              <Link
                className="font-medium underline"
                to={festivalRoutes.upgrades(festival.festivalCompanyId)}
              >
                Manage licence and upgrades
              </Link>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your Festival company loop</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <p>
            <strong>1. Fund the company</strong>
            <span className="mt-1 block text-muted-foreground">
              Use normal company banking, ownership and finance.
            </span>
          </p>
          <p>
            <strong>2. Buy upgrades</strong>
            <span className="mt-1 block text-muted-foreground">
              Improve the eleven permanent Festival areas.
            </span>
          </p>
          <p>
            <strong>3. Plan the annual event</strong>
            <span className="mt-1 block text-muted-foreground">
              Choose the line-up, budget, tickets and launch timing.
            </span>
          </p>
          <p>
            <strong>4. Collect the result</strong>
            <span className="mt-1 block text-muted-foreground">
              The game simulates operations, attendance and profit.
            </span>
          </p>
        </CardContent>
      </Card>

      <p>
        {festival.configurationComplete
          ? "The company identity and annual Festival defaults are configured."
          : "Complete the initial company setup to create the first annual Festival."}
      </p>

    </main>
  );
}

export function FestivalUpgradesPage() {
  const { festivalCompanyId } = useParams();
  return <FestivalUpgradeWorkspace festivalCompanyId={festivalCompanyId!} />;
}

const formatFestivalDate = (value: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00`));

const Summary = ({ title, value }: { title: string; value: string }) => (
  <Card>
    <CardHeader>
      <CardTitle className="text-sm">{title}</CardTitle>
    </CardHeader>
    <CardContent>{value}</CardContent>
  </Card>
);

export const editionNavigation = [
  { section: "overview", label: "Plan" },
  { section: "applications", label: "Line-up" },
  { section: "finance", label: "Tickets & budget" },
  { section: "live", label: "Run Festival" },
  { section: "history", label: "Results" },
] as const;

type SimplifiedEditionSection = (typeof editionNavigation)[number]["section"];

function editionSectionRoute(
  section: SimplifiedEditionSection,
  festivalCompanyId: string,
  editionId: string,
) {
  switch (section) {
    case "overview":
      return festivalRoutes.edition(festivalCompanyId, editionId);
    case "applications":
      return festivalRoutes.applications(festivalCompanyId, editionId);
    case "finance":
      return festivalRoutes.finance(festivalCompanyId, editionId);
    case "live":
      return festivalRoutes.live(festivalCompanyId, editionId);
    case "history":
      return festivalRoutes.history(festivalCompanyId, editionId);
  }
}

export function FestivalEditionShell() {
  const { festivalCompanyId, editionId } = useParams();
  const { pathname } = useLocation();
  const editionsQuery = useQuery({
    queryKey: festivalCompanyEditionsQueryKey(festivalCompanyId!),
    enabled: Boolean(festivalCompanyId),
    queryFn: () => getFestivalCompanyEditions(festivalCompanyId!),
  });
  const query = useQuery({
    queryKey: ["festival-owner-resolution", festivalCompanyId, editionId],
    enabled: Boolean(festivalCompanyId && editionId),
    queryFn: () => resolveOwnerFestivalIdentifier(festivalCompanyId!, editionId),
  });

  if (query.isLoading || editionsQuery.isLoading) {
    return (
      <main className="p-6" role="status">
        Resolving annual Festival…
      </main>
    );
  }

  if (query.error || editionsQuery.error) {
    return (
      <RouteState
        title="Festival access denied"
        body="Your active character does not have authority to manage this company-owned Festival."
      />
    );
  }

  if (!query.data || query.data.status !== "resolved") {
    return <ResolutionState status={query.data?.status ?? "not_found"} />;
  }

  const edition = editionsQuery.data?.editions.find(item => item.festivalEditionId === editionId);
  if (!edition) return <RouteState title="Festival unavailable" body="This annual Festival could not be loaded." />;
  const historyPath = festivalRoutes.history(festivalCompanyId!, editionId!);
  const planPath = festivalRoutes.edition(festivalCompanyId!, editionId!);
  const planReady = edition.planningStatus === "ready" && edition.planBindings.site;
  if (!edition.editable && pathname !== historyPath) return <Navigate replace to={historyPath} />;
  if (edition.editable && pathname === historyPath) return <Navigate replace to={planPath} />;
  if (edition.editable && !planReady && pathname !== planPath) return <Navigate replace to={planPath} />;
  const visibleNavigation = edition.editable
    ? editionNavigation.filter(item => item.section !== "history")
    : editionNavigation.filter(item => item.section === "history");

  return (
    <main className={uiV2Class ? `${uiV2Class} mx-auto max-w-7xl min-w-0 space-y-3 p-3 md:p-4` : "mx-auto max-w-7xl space-y-5 p-4 md:p-6"}>
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link className="underline" to={festivalRoutes.company(festivalCompanyId!)}>
          Festival company
        </Link>{" "}
        /{" "}
        <Link className="underline" to={festivalRoutes.editions(festivalCompanyId!)}>
          Annual Festivals
        </Link>{" "}
        / <span>{query.data.editionYear ?? "Current Festival"}</span>
      </nav>

      {uiV2Class && <FestivalWorkspaceBanner eyebrow="Annual edition" title={edition.name} description={edition.editable ? "Manage the annual plan, artist programme, ticket budget and festival operations." : "Archived edition · existing results are read-only."} metrics={[{label:"Edition status",value:edition.status.replaceAll("_"," ")},{label:"Planning",value:edition.planningStatus.replaceAll("_"," ")},{label:"Readiness",value:typeof edition.readinessScore === "number" ? `${edition.readinessScore}%` : "Unavailable"}]} />}
      <header className={uiV2Class ? "sr-only" : "space-y-1"}>
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Annual company event
        </p>
        <h1 className="text-3xl font-bold">
          Festival {query.data.editionYear ?? ""}
        </h1>
      </header>

      <FestivalOwnerNavigation
        festivalCompanyId={festivalCompanyId!}
        currentEditionId={editionId!}
      />

      <nav
        className={uiV2Class ? "grid grid-cols-2 gap-1 rounded-lg border bg-card p-1 sm:grid-cols-3 lg:grid-cols-5" : "-mx-1 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"}
        aria-label="Annual Festival navigation"
      >
        {visibleNavigation.map(({ section, label }, index) => {
          const to = editionSectionRoute(
            section,
            festivalCompanyId!,
            editionId!,
          );
          const active = pathname === to;
          const unavailable = edition.editable && !planReady && section !== "overview";
          if (unavailable) return <span key={section} aria-disabled="true" className="flex min-h-11 shrink-0 items-center rounded-md bg-muted px-3 text-xs text-muted-foreground opacity-60">{index + 1}. {label}</span>;
          return (
            <Link
              aria-current={active ? "step" : undefined}
              className={`flex min-h-11 shrink-0 items-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
              key={section}
              to={to}
            >
              {edition.editable ? `${index + 1}. ` : ""}{label}
            </Link>
          );
        })}
      </nav>

      <Outlet context={query.data} />
    </main>
  );
}

export function FestivalEditionWorkspace({ section }: { section: string }) {
  const { festivalCompanyId, editionId } = useParams();

  if (!festivalCompanyId || !editionId) {
    return (
      <RouteState
        title="Festival not found"
        body="This annual Festival route is missing its identifiers."
      />
    );
  }

  switch (section) {
    case "overview":
      return (
        <FestivalEditionOverview
          festivalCompanyId={festivalCompanyId}
          editionId={editionId}
        />
      );
    case "applications":
      return (
        <FestivalEditionApplications
          festivalCompanyId={festivalCompanyId}
          editionId={editionId}
        />
      );
    case "finance":
      return (
        <FestivalEditionFinance
          festivalCompanyId={festivalCompanyId}
          editionId={editionId}
        />
      );
    case "live":
      return (
        <FestivalLiveControlRoom
          companyId={festivalCompanyId}
          editionId={editionId}
        />
      );
    case "history":
      return <FestivalEditionHistory editionId={editionId} />;
    case "site":
      return (
        <Navigate
          replace
          to={festivalRoutes.edition(festivalCompanyId, editionId)}
        />
      );
    case "schedule":
    case "contracts":
      return (
        <Navigate
          replace
          to={festivalRoutes.applications(festivalCompanyId, editionId)}
        />
      );
    case "operations":
    case "sponsorship":
    case "launch":
    case "settlement":
      return (
        <Navigate
          replace
          to={festivalRoutes.live(festivalCompanyId, editionId)}
        />
      );
    default:
      return (
        <Navigate
          replace
          to={festivalRoutes.edition(festivalCompanyId, editionId)}
        />
      );
  }
}

export function PublicFestivalEditionPage() {
  const { festivalCompanyIdentifier, editionIdentifier } = useParams();
  const query = useQuery({
    queryKey: [
      "public-festival-resolution",
      festivalCompanyIdentifier,
      editionIdentifier,
    ],
    queryFn: () =>
      resolvePublicFestivalIdentifier(
        festivalCompanyIdentifier!,
        "festival_company",
        editionIdentifier,
      ),
  });

  const resolved = query.data?.status === "resolved" ? query.data : null;
  // Edition routes must never display a different year's current programme.
  // The public projection exposes its actual editionId, not a guessed date.
  const current = usePublicFestival(resolved?.publicSlug ?? undefined);
  const results = useQuery({
    queryKey: ["public-festival-history", resolved?.editionId],
    enabled: Boolean(resolved?.editionId),
    queryFn: () => settlementRepository.history(resolved!.editionId!),
  });

  if (query.isLoading) {
    return (
      <main className="p-6" role="status">
        Resolving Festival…
      </main>
    );
  }

  if (!resolved) {
    return <ResolutionState status={query.data?.status ?? "unavailable"} />;
  }

  if (results.isLoading || current.isLoading) {
    return <main className="p-6" role="status">Loading Festival programme…</main>;
  }

  // Completed editions retain their immutable settlement results.
  if (!results.data && current.data?.editionId === resolved.editionId) {
    return <PublicFestivalPage publicSlug={resolved.publicSlug} />;
  }

  return (
    <PublicEditionHistory
      editionId={resolved.editionId!}
      slug={resolved.publicSlug!}
      year={resolved.editionYear}
    />
  );
}

function PublicEditionHistory({
  editionId,
  slug,
  year,
}: {
  editionId: string;
  slug: string;
  year?: number;
}) {
  const query = useQuery({
    queryKey: ["public-festival-history", editionId],
    queryFn: () => settlementRepository.history(editionId),
  });

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-6">
      <nav aria-label="Breadcrumb">
        <Link to={festivalRoutes.publicCompany(slug)}>Festival company</Link> /
        Annual Festival
      </nav>
      <h1 className="text-3xl font-bold">
        {query.data?.festivalName ?? "Festival"} {year}
      </h1>
      {query.isLoading ? (
        <p role="status">Loading Festival results…</p>
      ) : query.isError ? (
        <p role="alert">Festival results are temporarily unavailable. Please try again later.</p>
      ) : !query.data ? (
        <Card>
          <CardHeader>
            <CardTitle>Festival programme and tickets</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p>This edition has no completed public results yet. The current public Festival page shows the announced line-up, published performance times and ticket availability.</p>
            <Link className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" to={festivalRoutes.publicCompany(slug)}>
              View Festival programme and tickets
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Summary
            title="Dates"
            value={`${query.data.dates?.startsOn ?? "—"} – ${
              query.data.dates?.endsOn ?? "—"
            }`}
          />
          <Summary
            title="Attendance"
            value={(query.data.attendance ?? 0).toLocaleString("en-GB")}
          />
          <Summary
            title="Audience rating"
            value={`${query.data.audienceScore ?? "—"}/100`}
          />
          <Summary
            title="Result"
            value={query.data.profitabilityBand.replaceAll("_", " ")}
          />
          <Summary
            title="Headliners"
            value={query.data.headliners.map(String).join(", ") || "—"}
          />
          <Summary
            title="Reputation"
            value={`${query.data.reputationChange >= 0 ? "+" : ""}${
              query.data.reputationChange
            }`}
          />
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        This result is frozen after the game automatically completes Festival
        finances and outcomes. Private company figures are not published.
      </p>
    </main>
  );
}

export function LegacyFestivalRedirect({
  target,
}: {
  target: "overview" | "schedule" | "operations";
}) {
  const { festivalId, editionId } = useParams();
  const { search } = useLocation();
  const query = useQuery({
    queryKey: ["legacy-festival-redirect", festivalId, editionId],
    queryFn: () => resolveOwnerFestivalIdentifier(festivalId!, editionId),
  });

  if (query.isLoading) {
    return <main className="p-6">Resolving historical Festival route…</main>;
  }

  if (
    !query.data ||
    query.data.status !== "resolved" ||
    !query.data.festivalCompanyId ||
    !query.data.editionId
  ) {
    return <ResolutionState status={query.data?.status ?? "not_found"} />;
  }

  const destination =
    target === "overview"
      ? festivalRoutes.edition(
          query.data.festivalCompanyId,
          query.data.editionId,
        )
      : target === "schedule"
        ? festivalRoutes.applications(
            query.data.festivalCompanyId,
            query.data.editionId,
          )
        : festivalRoutes.live(
            query.data.festivalCompanyId,
            query.data.editionId,
          );

  return <Navigate replace to={`${destination}${search}`} />;
}

export const RouteState = ({
  title,
  body,
}: {
  title: string;
  body: string;
}) => (
  <main className="mx-auto max-w-2xl p-8">
    <h1 className="text-3xl font-bold">{title}</h1>
    <p className="mt-3">{body}</p>
  </main>
);

export function ResolutionState({ status }: { status: string }) {
  if (status === "legacy_only") {
    return (
      <RouteState
        title="Historical Festival record"
        body="This read-only legacy record has no canonical company mapping. Applications, purchases and management actions are unavailable."
      />
    );
  }
  if (status === "ambiguous") {
    return (
      <RouteState
        title="Festival mapping needs repair"
        body="More than one mapping exists, so the application will not guess a destination."
      />
    );
  }
  if (status === "unavailable") {
    return (
      <RouteState
        title="Festival service unavailable"
        body="Festival resolution is temporarily unavailable."
      />
    );
  }
  return (
    <RouteState
      title="Festival not found"
      body="No Festival matches this identifier."
    />
  );
}

export function LegacyFestivalSetupRedirect() {
  const { festivalCompanyId } = useParams();
  const { search } = useLocation();
  return (
    <Navigate
      replace
      to={`${festivalRoutes.company(festivalCompanyId!)}${search}`}
    />
  );
}