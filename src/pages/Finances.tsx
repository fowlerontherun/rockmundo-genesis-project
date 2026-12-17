import { useState } from "react";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { formatMoney } from "@/lib/financeFormatting";
import { Wallet, TrendingUp, TrendingDown, Landmark, Users, Receipt, Handshake, Heart, History, Building2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, DollarSign, Loader2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useFinances } from "@/hooks/useFinances";
import { FinanceSummaryCards } from "@/components/finance/FinanceSummaryCards";
import { IncomeBreakdownChart } from "@/components/finance/IncomeBreakdownChart";
import { IncomeExpenseChart } from "@/components/finance/IncomeExpenseChart";
import { SpendingCategoriesChart } from "@/components/finance/SpendingCategoriesChart";
import { BandFinanceDetail } from "@/components/finance/BandFinanceDetail";
import { PersonalFinanceBreakdown } from "@/components/finance/PersonalFinanceBreakdown";
import { TransactionsList } from "@/components/finance/TransactionsList";
import { SponsorshipTypesPanel } from "@/components/finance/SponsorshipTypesPanel";
import { CityTreasuryCard } from "@/components/finance/CityTreasuryCard";
import { FinancialHistoryLedger } from "@/components/finance/FinancialHistoryLedger";
import { IncomeTaxStatements } from "@/components/finance/IncomeTaxStatements";
import { PlayerFinanceHub } from "@/components/finance/PlayerFinanceHub";
import { CharityDonationsTab } from "@/components/finance/CharityDonationsTab";
import { FinanceScopeNav } from "@/components/finance/FinanceScopeNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FinancialObligationsPanel } from "@/components/finance/FinancialObligationsPanel";
import {
  CanonicalInvestmentsPanel,
  CanonicalLoansPanel,
  OtherCurrencyBalancesPanel,
} from "@/components/finance/CanonicalFinanceHoldings";

const Finances = () => {
  const [chartsOpen, setChartsOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const allowedTabs = ["overview", "personal", "bands", "investments", "loans", "obligations", "charity", "sponsorships", "city", "transactions", "ledger"];
  const financeTabPath = (value: string) => { const next = new URLSearchParams(searchParams); next.set("tab", value); return `?${next.toString()}`; };
  const tab = allowedTabs.includes(searchParams.get("tab") ?? "") ? searchParams.get("tab")! : "overview";
  const {
    bands,
    transactions,
    investments,
    loans,
    summary,
    earningsBySource,
    monthlyLedger,
    otherCurrencyBalances,
    isLoading,
    error,
    refetch,
  } = useFinances();

  if (isLoading) {
    return (
      <FMPageScaffold title="Financial Command Center" icon={DollarSign} backTo="/career">
        <div className="flex min-h-[400px] items-center justify-center">
          <Loader2 className="h-8 w-8 motion-safe:animate-spin text-primary" />
        </div>
      </FMPageScaffold>
    );
  }

  if (error) {
    return (
      <FMPageScaffold title="Financial Command Center" icon={DollarSign} backTo="/career">
        <Card className="border-destructive/40">
          <CardContent className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-center">
            <AlertCircle className="h-8 w-8 text-destructive" />
            <div><p className="font-semibold">Financial data could not be loaded</p><p className="text-sm text-muted-foreground">The canonical finance dashboard did not return successfully.</p></div>
            <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title="Financial Command Center"
      subtitle="Manage personal balances, income, spending, debts and separate band treasuries."
      icon={DollarSign}
      backTo="/career"
    >
      <FinanceScopeNav current={tab === "bands" ? "band" : "personal"} />
      <p className="text-xs text-muted-foreground">Personal snapshot — band and company cash are not available for personal spending.</p>
      <FinanceSummaryCards summary={summary} />
      <OtherCurrencyBalancesPanel balances={otherCurrencyBalances} />

      <Tabs value={tab} onValueChange={(value) => { const next = new URLSearchParams(searchParams); if (value === "overview") next.delete("tab"); else next.set("tab", value); setSearchParams(next, { replace: true }); }} className="space-y-6">
        <div className="flex flex-wrap gap-2" aria-label="Financial services">
          <Button asChild size="sm" variant="outline"><Link to="/finance/banking">Banking</Link></Button>
          <Button asChild size="sm" variant="outline"><Link to="/finance/properties">Properties</Link></Button>
        </div>
        <TabsList aria-label="Finance sections" className="h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="personal">Personal & tax</TabsTrigger>
          <TabsTrigger value="bands">Band treasuries</TabsTrigger>
          <TabsTrigger value="investments">Investments</TabsTrigger>
          <TabsTrigger value="loans">Loans</TabsTrigger>
          <TabsTrigger value="obligations">Obligations</TabsTrigger>
          <TabsTrigger value="charity">Charity</TabsTrigger>
          <TabsTrigger value="sponsorships">Sponsorships</TabsTrigger>
          <TabsTrigger value="city">City Treasury</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="ledger">Wallet Ledger</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <section aria-label="Financial breakdowns" className="space-y-3">
            <h2 className="text-lg font-semibold">Explore your finances</h2>
            <OverviewGrid>
              <OverviewPanel title="Personal & tax" icon={Wallet} to={financeTabPath("personal")} value={formatMoney(summary.personalAccounts, summary.currencyCode)} description="Across personal accounts" />
              <OverviewPanel title="Income & spending" icon={TrendingUp} to={financeTabPath("transactions")} value={formatMoney(summary.monthlyIncome - summary.monthlyExpenses, summary.currencyCode)} description="Average monthly net cash flow" />
              <OverviewPanel title="Band treasuries" icon={Users} to={financeTabPath("bands")} value={bands.length} description="Separate from personal spending" />
              <OverviewPanel title="Investments" icon={Landmark} to={financeTabPath("investments")} value={formatMoney(summary.investmentValue, summary.currencyCode)} description="Current investment value" />
              <OverviewPanel title="Loans" icon={TrendingDown} to={financeTabPath("loans")} description="Review borrowing and repayments" />
              <OverviewPanel title="Obligations" icon={Receipt} to={financeTabPath("obligations")} description="Bills and upcoming commitments" />
              <OverviewPanel title="Sponsorships" icon={Handshake} to={financeTabPath("sponsorships")} description="Commercial opportunities" />
              <OverviewPanel title="Charity" icon={Heart} to={financeTabPath("charity")} description="Donations" />
              <OverviewPanel title="City treasury" icon={Building2} to={financeTabPath("city")} description="Public finances" />
              <OverviewPanel title="Wallet ledger" icon={History} to={financeTabPath("ledger")} description="Full balance history" />
            </OverviewGrid>
          </section>
          <details open={chartsOpen} onToggle={event => setChartsOpen(event.currentTarget.open)} className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer font-medium">Detailed financial charts and recent transactions</summary>
            {chartsOpen && <div className="mt-4 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <PersonalFinanceBreakdown summary={summary} />
            <BandFinanceDetail bands={bands} />
          </div>
          <IncomeExpenseChart data={monthlyLedger} currencyCode={summary.currencyCode} />
          <div className="grid gap-6 lg:grid-cols-2">
            <IncomeBreakdownChart earningsBySource={earningsBySource} currencyCode={summary.currencyCode} />
            <SpendingCategoriesChart transactions={transactions} currencyCode={summary.currencyCode} />
          </div>
          <TransactionsList transactions={transactions.slice(0, 10)} currencyCode={summary.currencyCode} />
            </div>}
          </details>
        </TabsContent>

        <TabsContent value="personal" className="space-y-6">
          <PlayerFinanceHub summary={summary} transactions={transactions} />
          <IncomeTaxStatements />
        </TabsContent>

        <TabsContent value="bands" className="space-y-6">
          <BandFinanceDetail bands={bands} />
          {bands.map((band) => <section key={band.id} className="space-y-2"><h3 className="font-semibold">{band.name}</h3><IncomeTaxStatements bandId={band.id} /></section>)}
        </TabsContent>

        <TabsContent value="investments" className="space-y-6">
          <CanonicalInvestmentsPanel investments={investments} currencyCode={summary.currencyCode} />
        </TabsContent>

        <TabsContent value="loans" className="space-y-6">
          <CanonicalLoansPanel loans={loans} />
        </TabsContent>

        <TabsContent value="obligations" className="space-y-6">
          <FinancialObligationsPanel />
        </TabsContent>

        <TabsContent value="charity" className="space-y-6">
          <CharityDonationsTab cash={summary.cash} currencyCode={summary.currencyCode} />
        </TabsContent>

        <TabsContent value="sponsorships" className="space-y-6">
          <SponsorshipTypesPanel />
        </TabsContent>

        <TabsContent value="city" className="space-y-6">
          <CityTreasuryCard />
        </TabsContent>

        <TabsContent value="transactions" className="space-y-6">
          <TransactionsList transactions={transactions} currencyCode={summary.currencyCode} />
        </TabsContent>

        <TabsContent value="ledger" className="space-y-6">
          <FinancialHistoryLedger />
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default Finances;
