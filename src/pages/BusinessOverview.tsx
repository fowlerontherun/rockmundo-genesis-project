import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { recordedCompanyMoney } from "@/components/company/businessPresentation";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { BarChart3, TrendingUp, Wallet, Disc3 } from "lucide-react";
import { formatCompanyMoney } from "@/lib/companyFinancePresentation";
import { Link } from "react-router-dom";
import { Building2, Briefcase, DollarSign, Megaphone, Search, Users } from "lucide-react";
import { FinanceScopeNav } from "@/components/finance/FinanceScopeNav";
import { PageErrorState } from "@/components/ui/page-state";
import HubLayout from "@/components/hub/HubLayout";
import { businessHubNavigation } from "@/config/hubNavigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCompanies, useCompanyFinancialSummary } from "@/hooks/useCompanies";
import { Skeleton } from "@/components/ui/skeleton";

const formatCurrency = formatCompanyMoney;

export default function BusinessOverview() {
  const { data: companies, isLoading: companiesLoading, isError: companiesError, refetch: retryCompanies } = useCompanies();
  const { data: financialSummary, isLoading: summaryLoading, isError: summaryError, refetch: retrySummary } = useCompanyFinancialSummary();
  const hasCompanies = Boolean(companies?.length);

  const actions = [
    { label: "Browse companies", path: "/world/companies", icon: Search },
    { label: "Find a job", path: "/career/employment", icon: Briefcase },
    { label: "Manage companies", path: "/business/companies", icon: Building2 },
  ];

  return (
    <HubLayout
      title="Business"
      description="Manage owned companies, staff, recruitment, company finances, advertising, labels and operational reports without mixing them with public discovery or personal career progress."
      icon={Building2}
      overviewPath="/business"
      navigation={businessHubNavigation}
      actions={actions}
    >
      {uiV2Class && <div className={uiV2Class}><CareerFinanceHeader eyebrow="Business / Portfolio" scene="office" title="Business headquarters" description="Oversee your businesses, staff and industry operations. Company balances are separate from personal and band funds." metrics={[{label:"Owned company records",value:companiesLoading || companiesError || !companies ? "—" : companies.length},{label:"Recorded company balances",value:summaryLoading || summaryError ? "—" : recordedCompanyMoney(financialSummary?.total_balance)},{label:"30-day posted income",value:summaryLoading || summaryError ? "—" : recordedCompanyMoney(financialSummary?.monthly_income)},{label:"30-day operating profit/loss",value:summaryLoading || summaryError ? "—" : recordedCompanyMoney(financialSummary?.monthly_net)}]} links={[{label:"Manage companies",to:"/business/companies"},{label:"Company reports",to:"/business/reports"}]} /></div>}
      <FinanceScopeNav current="company" />
      {companiesError ? <PageErrorState title="Companies unavailable" onRetry={() => void retryCompanies()} /> : companiesLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-32" />)}</div>
      ) : hasCompanies ? (
        <div className="space-y-6">
          {summaryError && <PageErrorState title="Company financial summary unavailable" onRetry={() => void retrySummary()} />}
          <section aria-label="Company management overview" className="space-y-3">
            <h2 className="text-lg font-semibold">Company overview</h2>
            <OverviewGrid>
              <OverviewPanel title="Companies managed" icon={Building2} to="/business/companies" value={companies?.length ?? 0} description="Manage individual companies" />
              <OverviewPanel title="Company cash" icon={Wallet} to="/business/finances" value={summaryLoading ? "…" : summaryError || !financialSummary ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary.total_balance) : formatCurrency(financialSummary.total_balance ?? 0)} description="Recorded balances, not a consolidated bank account" />
              <OverviewPanel title="30-day revenue" icon={TrendingUp} to="/business/finances" value={summaryLoading ? "…" : summaryError || !financialSummary ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary.monthly_income) : formatCurrency(financialSummary.monthly_income ?? 0)} description="Posted income · last 30 UTC dates" />
              <OverviewPanel title="30-day profit/loss" icon={BarChart3} to="/business/reports" value={summaryLoading ? "…" : summaryError || !financialSummary ? "Unavailable" : uiV2Class ? recordedCompanyMoney(financialSummary.monthly_net) : formatCurrency(financialSummary.monthly_net ?? 0)} description="Operating profit before separately reported corporate tax" />
              <OverviewPanel title="Staff & recruitment" icon={Users} to="/business/recruitment" description="Review recruitment and applications" />
              <OverviewPanel title="Advertising" icon={Megaphone} to="/business/advertising" description="Public relations and campaigns" />
              <OverviewPanel title="Record labels" icon={Disc3} to="/business/labels" description="Label operations" />
              <OverviewPanel title="Reports" icon={DollarSign} to="/business/reports" description="Operational and financial breakdowns" />
            </OverviewGrid>
          </section>
        </div>
      ) : (
        <Card className="border-dashed"><CardContent className="py-10 text-center"><Building2 className="mx-auto mb-4 h-10 w-10 text-primary" /><h2 className="text-xl font-semibold">No business to manage yet</h2><p className="mx-auto mt-2 max-w-2xl text-muted-foreground">Business is for company operations. Discover public companies in World, look for employment in Career, or create a company from the Companies page when you are ready.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><Button asChild><Link to="/business/companies">Create or manage companies</Link></Button><Button asChild variant="outline"><Link to="/world/companies">Browse public companies</Link></Button><Button asChild variant="outline"><Link to="/career/employment">Find a job</Link></Button></div></CardContent></Card>
      )}
    </HubLayout>
  );
}
