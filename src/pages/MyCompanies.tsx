import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { matchesCompany, recordedCompanyMoney } from "@/components/company/businessPresentation";
import { formatCompanyMoney } from "@/lib/companyFinancePresentation";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FinanceScopeNav } from "@/components/finance/FinanceScopeNav";
import {
  AlertTriangle,
  Banknote,
  Building2,
  DollarSign,
  PieChart,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Users,
  Network,
  Tent,
  BarChart3,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { CompanyCard } from "@/components/company/CompanyCard";
import { CompanySynergies } from "@/components/company/CompanySynergies";
import { CreateCompanyDialog } from "@/components/company/CreateCompanyDialog";
import { VipGate } from "@/components/company/VipGate";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import {
  FestivalCompanyCard,
  FestivalCompanyEligibilityCard,
  useOwnedFestivalCompanies,
} from "@/features/festival-company";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useAuth } from "@/hooks/use-auth-context";
import { useAllCompanyTaxRecords } from "@/hooks/useCompanyFinance";
import { useCompanies, useCompanyFinancialSummary } from "@/hooks/useCompanies";
import { cn } from "@/lib/utils";

const formatCurrency = formatCompanyMoney;

export const CompanyDashboardContent = () => {
  const [companySearch, setCompanySearch] = useState("");
  const { loading: authLoading } = useAuth();
  const { isLoading: profileLoading } = useActiveProfile();
  const {
    data: companies,
    isLoading: companiesLoading,
    isError: companiesError,
    error,
    refetch,
  } = useCompanies();
  const {
    data: festivalCompanies = [],
    isLoading: festivalCompaniesLoading,
    isError: festivalCompaniesError,
    error: festivalCompaniesQueryError,
    refetch: refetchFestivalCompanies,
  } = useOwnedFestivalCompanies();
  const { data: financialSummary, isLoading: summaryLoading, isError: summaryError, refetch: retrySummary } =
    useCompanyFinancialSummary();
  const companyIds = companies?.map((company) => company.id) || [];


  const holdingCompanies =
    companies?.filter((company) => company.company_type === "holding") || [];
  const subsidiaries =
    companies?.filter((company) => company.parent_company_id != null) || [];
  const hasCompanies = Boolean(companies?.length);
  const hasFestivalCompanies = festivalCompanies.length > 0;
  const standaloneFestivals = festivalCompanies.filter(festival => !companies?.some(company => company.festival_company_id === festival.festivalCompanyId));
  const totalCompanyCount = (companies?.length ?? 0) + standaloneFestivals.length;
  const location = useLocation();
  const navigate = useNavigate();
  const requested = new URLSearchParams(location.search).get("tab");
  const activeTab = location.hash === "#festivals" ? "festivals" :
    !hasCompanies ? (requested === "all" ? "all" : hasFestivalCompanies ? "festivals" : "all") :
    ["all", "holding", "subsidiaries", "synergies", "finances", "reports", "festivals"].includes(requested ?? "") ? requested! :
    !hasCompanies && hasFestivalCompanies ? "festivals" : "all";
  const changeTab = (value: string) => {
    const next = new URLSearchParams(location.search);
    if (value === "festivals") next.delete("tab"); else next.set("tab", value);
    navigate({ pathname: location.pathname, search: next.toString(), hash: value === "festivals" ? "#festivals" : "" }, { replace: true });
  };
  const summaryUnavailable = summaryLoading || summaryError || !financialSummary;
  const showSummary = activeTab === "finances" || activeTab === "reports";
  const { data: pendingTaxes = [], isLoading: taxesLoading, isError: taxesError, refetch: retryTaxes } = useAllCompanyTaxRecords(showSummary ? companyIds : []);
  const totalPendingTax = pendingTaxes.reduce(
    (sum, tax) =>
      sum + Number(tax.tax_amount) + (Number(tax.penalty_amount) || 0),
    0,
  );
  const overdueTaxCount = pendingTaxes.filter(
    (tax) => tax.status === "overdue",
  ).length;

  if (
    authLoading ||
    profileLoading ||
    companiesLoading ||
    festivalCompaniesLoading
  ) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(4)].map((_, index) => (
            <Skeleton key={index} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={uiV2Class ? `${uiV2Class} min-w-0 space-y-3` : "space-y-6"}>
      {uiV2Class && <CareerFinanceHeader eyebrow="Business / Portfolio" scene="office" title="Your company portfolio" description="Recorded company balances and operating reports. Funds remain within their respective companies." metrics={[{label:"Company records",value:companiesError || festivalCompaniesError ? "—" : totalCompanyCount},{label:"Recorded balances",value:summaryUnavailable ? "—" : recordedCompanyMoney(financialSummary?.total_balance)},{label:"30-day operating profit/loss",value:summaryUnavailable ? "—" : recordedCompanyMoney(financialSummary?.monthly_net)}]} links={[{label:"Business headquarters",to:"/business"},{label:"Reports",to:"/my-companies?tab=reports"}]} />}
      <FinanceScopeNav current="company" />
      {companiesError ? (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Companies could not be loaded
            </CardTitle>
            <CardDescription>
              {error instanceof Error
                ? error.message
                : "Something went wrong while loading your companies."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {festivalCompaniesError ? (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Festival companies could not be loaded
            </CardTitle>
            <CardDescription>
              {festivalCompaniesQueryError instanceof Error
                ? festivalCompaniesQueryError.message
                : "Your Festival companies are temporarily unavailable."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => void refetchFestivalCompanies()}
            >
              Retry Festival companies
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Tabs value={activeTab} onValueChange={changeTab} className="space-y-4">
        <div className="flex flex-col gap-3">
          <SummaryTabsList label="Company management sections" className="grid-cols-2 lg:grid-cols-4">
            <SummaryTab tab="all" title="All companies" icon={Building2} value={companiesError || festivalCompaniesError ? "Unavailable" : totalCompanyCount} description="Your business portfolio" />
            {hasCompanies && <>
              <SummaryTab tab="finances" title="Finances" icon={Banknote} value={summaryLoading ? "Loading…" : summaryUnavailable || financialSummary?.total_balance == null ? "Unavailable" : formatCurrency(financialSummary.total_balance)} description="Recorded company balances" />
              <SummaryTab tab="reports" title="Reports" icon={BarChart3} value={summaryLoading ? "Loading…" : summaryUnavailable || financialSummary?.monthly_net == null ? "Unavailable" : formatCurrency(financialSummary.monthly_net)} description="30-day operating profit/loss" />
              <SummaryTab tab="holding" title="Holding" icon={Network} value={holdingCompanies.length} description="Parent companies" />
              <SummaryTab tab="subsidiaries" title="Subsidiaries" icon={Building2} value={subsidiaries.length} description="Owned operating businesses" />
              <SummaryTab tab="synergies" title="Synergies" icon={Users} description="Cross-company benefits" />
            </>}
            <SummaryTab tab="festivals" title="Festivals" icon={Tent} value={festivalCompaniesError ? "Unavailable" : festivalCompanies.length} description="Festival companies and editions" />
          </SummaryTabsList>
          {hasCompanies ? (
            <CreateCompanyDialog
              holdingCompanies={holdingCompanies}
              allowedTypes={
                holdingCompanies.length === 0 ? ["holding"] : undefined
              }
            />
          ) : null}
        </div>

        {hasCompanies && (["finances", "reports"] as const).map(section => (
          <TabsContent key={section} value={section} className="space-y-3">
      {hasCompanies && showSummary ? (
        <>
          {summaryError && <p role="alert" className="text-sm">Company financial summary unavailable. <Button variant="outline" size="sm" onClick={() => void retrySummary()}>Retry</Button></p>}
          {taxesError && <p role="alert" className="text-sm">Company taxes unavailable. <Button variant="outline" size="sm" onClick={() => void retryTaxes()}>Retry</Button></p>}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Balance</CardTitle>
                <Banknote className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div
                  className={cn(
                    "text-xl xl:text-2xl font-semibold tabular-nums break-words",
                    (financialSummary?.total_balance || 0) < 0 &&
                      "text-destructive",
                  )}
                >
                  {summaryLoading ? (
                    <Skeleton className="h-8 w-24" />
                  ) : (
                    summaryUnavailable ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary?.total_balance) : formatCurrency(financialSummary?.total_balance ?? 0)
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Sum of recorded company balances, not personal cash
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  30-day revenue
                </CardTitle>
                <TrendingUp className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-xl xl:text-2xl font-semibold tabular-nums break-words text-emerald-500">
                  {summaryLoading ? (
                    <Skeleton className="h-8 w-24" />
                  ) : (
                    summaryUnavailable ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary?.monthly_income) : formatCurrency(financialSummary?.monthly_income ?? 0)
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Posted income · last 30 UTC dates
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  30-day expenses
                </CardTitle>
                <TrendingDown className="h-4 w-4 text-destructive" />
              </CardHeader>
              <CardContent>
                <div className="text-xl xl:text-2xl font-semibold tabular-nums break-words text-destructive">
                  {summaryLoading ? (
                    <Skeleton className="h-8 w-24" />
                  ) : (
                    summaryUnavailable ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary?.monthly_expenses) : formatCurrency(financialSummary?.monthly_expenses ?? 0)
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Operations + payroll (corporate tax separate)
                </p>
              </CardContent>
            </Card>

            <Card
              className={cn(
                (financialSummary?.monthly_net || 0) >= 0
                  ? "border-emerald-500/20"
                  : "border-destructive/20",
              )}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  30-day operating profit/loss
                </CardTitle>
                <PieChart className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div
                  className={cn(
                    "text-xl xl:text-2xl font-semibold tabular-nums break-words",
                    (financialSummary?.monthly_net || 0) >= 0
                      ? "text-emerald-500"
                      : "text-destructive",
                  )}
                >
                  {summaryLoading ? (
                    <Skeleton className="h-8 w-24" />
                  ) : (
                    summaryUnavailable ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary?.monthly_net) : formatCurrency(financialSummary?.monthly_net ?? 0)
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {summaryLoading || summaryUnavailable || (uiV2Class && financialSummary?.monthly_net == null) ? "Summary not verified" : (financialSummary?.monthly_net || 0) === 0 ? "Break-even" : (financialSummary?.monthly_net || 0) > 0
                    ? "Profitable"
                    : "Losing money"}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Workforce</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl xl:text-2xl font-semibold tabular-nums break-words">
                  {summaryLoading ? "…" : summaryUnavailable ? "Unavailable" : financialSummary?.total_employees ?? 0}
                </div>
                <p className="text-xs text-muted-foreground">
                  {summaryUnavailable ? "—" : financialSummary?.total_subsidiaries ?? 0} subsidiaries
                </p>
              </CardContent>
            </Card>

            <Card
              className={cn(
                totalPendingTax > 0 && "border-amber-500/30",
              )}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Pending Taxes
                </CardTitle>
                <Receipt className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div
                  className={cn(
                    "text-xl xl:text-2xl font-semibold tabular-nums break-words",
                    totalPendingTax > 0
                      ? "text-amber-500"
                      : "text-muted-foreground",
                  )}
                >
                  {taxesLoading ? "…" : taxesError ? "Unavailable" : formatCurrency(totalPendingTax)}
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-xs text-muted-foreground">
                    {taxesError || taxesLoading ? "—" : pendingTaxes.length} pending
                  </p>
                  {!taxesLoading && !taxesError && overdueTaxCount > 0 ? (
                    <Badge
                      variant="destructive"
                      className="px-1 py-0 text-[10px]"
                    >
                      <AlertTriangle className="mr-0.5 h-3 w-3" />
                      {overdueTaxCount} overdue
                    </Badge>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Estimated cash runway</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                {(() => {
                  if (summaryLoading || summaryUnavailable || (uiV2Class && (financialSummary?.monthly_expenses == null || financialSummary?.total_balance == null))) return <p className="text-sm text-muted-foreground">Runway unavailable</p>;
                  const dailyBurn =
                    (financialSummary?.monthly_expenses || 0) / 30;
                  const daysOfRunway =
                    dailyBurn > 0
                      ? Math.max(0, Math.floor((financialSummary?.total_balance || 0) / dailyBurn))
                      : Infinity;
                  return (
                    <>
                      <div className="text-xl xl:text-2xl font-semibold tabular-nums break-words">
                        {daysOfRunway === Infinity ? "—" : `${daysOfRunway}d`}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {dailyBurn > 0
                          ? `${formatCurrency(dailyBurn)}/day recorded expenses`
                          : "No recorded operating expenses; runway not estimated"}
                      </p>
                    </>
                  );
                })()}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}


            <h2 className="text-lg font-semibold">Individual company {section === "finances" ? "finances" : "reports"}</h2>
            <div className="grid gap-2 lg:grid-cols-2">
              {companies?.map(company => <Card key={company.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0"><p className="font-medium break-words">{company.name}</p><p className="text-xs text-muted-foreground">Recorded balance · {formatCurrency(company.balance)}</p></div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline"><Link to={`/company/${company.id}?tab=${section === "finances" ? "finances" : "analytics"}`}>{section === "finances" ? "Finance details" : "Analytics"}</Link></Button>
                  <Button asChild size="sm" variant="outline"><Link to={`/company/${company.id}?tab=employees`}>Staff</Link></Button>
                </div>
              </CardContent></Card>)}
            </div>
          </TabsContent>
        ))}
        {hasCompanies || hasFestivalCompanies ? (
          <TabsContent value="all" className="space-y-4">
            {uiV2Class && <div className="flex flex-wrap items-end gap-2 rounded-md border bg-card p-2"><div className="min-w-[min(100%,180px)] flex-1"><label htmlFor="company-search" className="text-xs font-medium">Find a company</label><Input id="company-search" value={companySearch} onChange={event => setCompanySearch(event.target.value)} placeholder="Name, industry or headquarters" /></div><Button size="sm" variant="outline" onClick={() => setCompanySearch("")}>Clear search</Button><p className="w-full text-xs text-muted-foreground" role="status">{companies?.filter(company => matchesCompany(company, companySearch)).length ?? 0} matching company records. Standalone Festival companies shown separately.</p></div>}
            <div className={uiV2Class ? "grid gap-2 lg:grid-cols-2 2xl:grid-cols-3" : "grid gap-4 lg:grid-cols-2 2xl:grid-cols-3"}>
              {companies?.filter(company => !uiV2Class || matchesCompany(company, companySearch)).map((company) => (
                <CompanyCard key={company.id} company={company} />
              ))}
              {standaloneFestivals.map((festival) => (
                <FestivalCompanyCard
                  key={festival.festivalCompanyId}
                  festival={festival}
                />
              ))}
            </div>
          </TabsContent>
        ) : null}

        {hasCompanies ? (
          <TabsContent value="holding" className="space-y-4">
            {holdingCompanies.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">
                    No holding companies yet.
                  </p>
                  <CreateCompanyDialog
                    trigger={
                      <Button variant="outline" className="mt-4">
                        <Plus className="mr-2 h-4 w-4" />
                        Create Holding Company
                      </Button>
                    }
                    allowedTypes={["holding"]}
                  />
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {holdingCompanies.map((company) => (
                  <CompanyCard key={company.id} company={company} />
                ))}
              </div>
            )}
          </TabsContent>
        ) : null}

        {hasCompanies ? (
          <TabsContent value="subsidiaries" className="space-y-4">
            {subsidiaries.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">
                    {holdingCompanies.length === 0
                      ? "Create a holding company first, then add subsidiaries."
                      : "No subsidiaries yet. Add your first subsidiary to grow your empire."}
                  </p>
                  {holdingCompanies.length > 0 ? (
                    <CreateCompanyDialog
                      trigger={
                        <Button variant="outline" className="mt-4">
                          <Plus className="mr-2 h-4 w-4" />
                          Create Subsidiary
                        </Button>
                      }
                      parentCompanyId={holdingCompanies[0]?.id}
                    />
                  ) : null}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {subsidiaries.map((company) => (
                  <CompanyCard key={company.id} company={company} />
                ))}
              </div>
            )}
          </TabsContent>
        ) : null}

        {hasCompanies ? (
          <TabsContent value="synergies" className="space-y-4">
            <CompanySynergies />
          </TabsContent>
        ) : null}

        <TabsContent value="festivals" className="space-y-4">
          <div className="rounded-lg border bg-card p-4 md:p-5">
            <h2 className="text-lg font-semibold">My Festivals</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Open the Festival owner dashboard to manage the company, upgrades,
              licence and current annual Festival.
            </p>
          </div>
          <FestivalCompanyEligibilityCard />
          {festivalCompanies.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {festivalCompanies.map((festival) => (
                <FestivalCompanyCard
                  key={festival.festivalCompanyId}
                  festival={festival}
                />
              ))}
            </div>
          ) : !festivalCompaniesError ? (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center">
                <Building2 className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                <p className="font-medium">No Festival companies yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Use the eligibility panel above to found your first Festival
                  company when you meet the requirements.
                </p>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        {!hasCompanies && !hasFestivalCompanies && !companiesError ? (
          <TabsContent value="all" className="space-y-4">
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <div className="mx-auto mb-4 w-fit rounded-full bg-primary/10 p-4">
                  <Building2 className="h-10 w-10 text-primary" />
                </div>
                <h3 className="mb-2 text-xl font-semibold">
                  Start Your Business Empire
                </h3>
                <p className="mb-6 max-w-md text-muted-foreground">
                  Create a holding company to begin building your music industry
                  empire, or open the Festivals tab to found a Festival company.
                </p>
                <CreateCompanyDialog
                  trigger={
                    <Button size="lg">
                      <Plus className="mr-2 h-4 w-4" />
                      Create Your First Company
                    </Button>
                  }
                />
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
};

const MyCompanies = () => (
  <FMPageScaffold
    className={uiV2Class}
    title="My Companies"
    subtitle="Manage your businesses and Festival companies in one place"
    icon={Building2}
    backTo="/business"
  >
    <VipGate
      feature="Company ownership"
      description="Run labels, factories, studios, Festival companies, and more."
    >
      <CompanyDashboardContent />
    </VipGate>
  </FMPageScaffold>
);

export default MyCompanies;
