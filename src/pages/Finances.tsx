import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { primaryCurrencyLedger } from "@/components/finance/careerFinancePresentation";
import { useState } from "react";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { formatMoney } from "@/lib/financeFormatting";
import { Wallet, TrendingUp, TrendingDown, Landmark, Users, Receipt, Handshake, Heart, History, Building2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, DollarSign, Loader2 } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useFinances } from "@/hooks/useFinances";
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
  const tab = allowedTabs.includes(searchParams.get("tab") ?? "") ? searchParams.get("tab")! : "overview";
  const {
    profile,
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

  if (error || (uiV2Class && !profile)) {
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
      className={uiV2Class}
      title="Financial Command Center"
      subtitle="Manage personal balances, income, spending, debts and separate band treasuries."
      icon={DollarSign}
      backTo="/career"
    >
      {uiV2Class && <CareerFinanceHeader title="Financial command centre" scene="bank" description={`Personal canonical snapshot · ${summary.currencyCode}. Wallet cash is included in personal accounts; band and company funds are separate.`} metrics={[{label:"Personal accounts incl. wallet",value:formatMoney(summary.personalAccounts, summary.currencyCode, 2)},{label:"Investments",value:formatMoney(summary.investmentValue, summary.currencyCode, 2)},{label:"Outstanding loans",value:formatMoney(summary.totalLoans, summary.currencyCode, 2)},{label:"Personal net worth",value:formatMoney(summary.netWorth, summary.currencyCode, 2)}]} links={[{label:"Banking",to:"/finance/banking"},{label:"Wallet ledger",to:"/finances?tab=ledger"}]} />}
      <FinanceScopeNav current={tab === "bands" ? "band" : "personal"} />
      <p className="text-xs text-muted-foreground">Personal snapshot — band and company cash are not available for personal spending.</p>

      <Tabs value={tab} onValueChange={(value) => { const next = new URLSearchParams(searchParams); if (value === "overview") next.delete("tab"); else next.set("tab", value); setSearchParams(next, { replace: true }); }} className="space-y-3">
        <div className="flex flex-wrap gap-2" aria-label="Financial services">
          <Button asChild size="sm" variant="outline"><Link to="/finance/properties">Properties</Link></Button>
        </div>
        <SummaryTabsList label="Finance sections" className="grid-cols-2 lg:grid-cols-4">
          <SummaryTab tab="overview" title="Personal net worth" icon={DollarSign} value={formatMoney(summary.netWorth, summary.currencyCode)} description="Overview · band treasuries excluded" />
          <SummaryTab tab="personal" title="Personal & tax" icon={Wallet} value={formatMoney(summary.cash, summary.currencyCode)} description={`Wallet cash · ${formatMoney(summary.personalAccounts, summary.currencyCode)} ${uiV2Class ? "personal accounts incl. wallet" : "across personal accounts"}`} />
          <SummaryTab tab="transactions" title="Income & spending" icon={TrendingUp} value={formatMoney(summary.monthlyIncome - summary.monthlyExpenses, summary.currencyCode)} description={`Average monthly net · ${formatMoney(summary.monthlyIncome, summary.currencyCode)} in / ${formatMoney(summary.monthlyExpenses, summary.currencyCode)} out`} />
          <SummaryTab tab="investments" title="Investments" icon={Landmark} value={formatMoney(summary.investmentValue, summary.currencyCode)} description={summary.totalInvested > 0 ? `${(((summary.investmentValue - summary.totalInvested) / summary.totalInvested) * 100).toFixed(1)}% return` : "Current investment value"} />
          <SummaryTab tab="bands" title="Band treasuries" icon={Users} value={bands.length} description="Separate from personal spending" />
          <SummaryTab tab="loans" title="Loans" icon={TrendingDown} value={formatMoney(summary.totalLoans, summary.currencyCode)} description="Outstanding loans · primary currency" />
          <SummaryTab tab="obligations" title="Obligations" icon={Receipt} description="Bills and upcoming commitments" />
          <SummaryTab tab="ledger" title="Wallet ledger" icon={History} description="Full balance history" />
          <SummaryTab tab="sponsorships" title="Sponsorships" icon={Handshake} description="Commercial opportunities" />
          <SummaryTab tab="charity" title="Charity" icon={Heart} description="Donations" />
          <SummaryTab tab="city" title="City treasury" icon={Building2} description="Public finances" />
        </SummaryTabsList>

        <TabsContent value="overview" className="space-y-4">
          <OtherCurrencyBalancesPanel balances={otherCurrencyBalances} />
          {uiV2Class && <><div className="grid gap-3 lg:grid-cols-2"><PersonalFinanceBreakdown summary={summary} /><IncomeExpenseChart data={primaryCurrencyLedger(monthlyLedger, summary.currencyCode)} currencyCode={summary.currencyCode} /></div><p className="text-xs text-muted-foreground">Recorded external income and spending · {summary.currencyCode} only. Internal transfers are excluded from cash flow.</p></>}
          <details open={chartsOpen} onToggle={event => setChartsOpen(event.currentTarget.open)} className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer font-medium">Detailed financial charts and recent transactions</summary>
            {chartsOpen && <div className="mt-4 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {!uiV2Class && <PersonalFinanceBreakdown summary={summary} />}
            <BandFinanceDetail bands={bands} />
          </div>
          {!uiV2Class && <IncomeExpenseChart data={monthlyLedger} currencyCode={summary.currencyCode} />}
          <div className="grid gap-6 lg:grid-cols-2">
            <IncomeBreakdownChart earningsBySource={earningsBySource} currencyCode={summary.currencyCode} />
            <SpendingCategoriesChart transactions={transactions} currencyCode={summary.currencyCode} />
          </div>
          <TransactionsList transactions={transactions.slice(0, 10)} currencyCode={summary.currencyCode} />
            </div>}
          </details>
        </TabsContent>

        <TabsContent value="personal" className="space-y-4">
          <OtherCurrencyBalancesPanel balances={otherCurrencyBalances} />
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
