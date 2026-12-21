import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { companyScene, recordedCompanyMoney } from "@/components/company/businessPresentation";
import { formatCompanyMoney } from "@/lib/companyFinancePresentation";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { panelValue, useCompanySectionCounts } from "@/hooks/useSectionPanelData";
import { useCompanyEmployeeRoster } from "@/components/company/CompanyEmployeeRoster";
import { useState } from "react";
import { 
  Building2, ArrowLeft, DollarSign, Users, MapPin, 
  TrendingUp, Settings, Plus, Disc, AlertTriangle,
  Calendar, ChevronRight, Wallet, Briefcase, Sparkles, Swords, Trophy, BarChart3, Newspaper, Package
} from "lucide-react";
import { CompanyNewsFeed } from "@/components/company/CompanyNewsFeed";
import { CompanyContractBoard } from "@/components/company/CompanyContractBoard";
import { CompanyEventsTimeline } from "@/components/company/CompanyEventsTimeline";
import { CompanyRivalries } from "@/components/company/CompanyRivalries";
import { MarketRankings } from "@/components/company/MarketRankings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { VipGate } from "@/components/company/VipGate";
import { SubsidiaryTree } from "@/components/company/SubsidiaryTree";
import { CreateCompanyDialog } from "@/components/company/CreateCompanyDialog";
import { CompanySettingsDialog } from "@/components/company/CompanySettingsDialog";
import { TransferLabelDialog } from "@/components/company/TransferLabelDialog";
import { CompanyFinanceDialog } from "@/components/company/CompanyFinanceDialog";
import { CompanyTaxOverview } from "@/components/company/CompanyTaxOverview";
import { PlayerStaffBonusCard } from "@/components/company/PlayerStaffBonusCard";
import { EmpireDashboard } from "@/components/company/EmpireDashboard";
import { CompanySharesPanel } from "@/components/company/CompanySharesPanel";
import { CompanyRecruitmentLifecycle } from "@/components/company/CompanyRecruitmentLifecycle";
import { CompanyWeeklyFinancePanel } from "@/components/company/CompanyWeeklyFinancePanel";
import { CompanyStorefrontManager } from "@/components/company/CompanyStorefrontManager";
import { CompanyAnalytics } from "@/components/company/CompanyAnalytics";
import { CompanyEmployeeRoster } from "@/components/company/CompanyEmployeeRoster";
import { CompanyShiftBoard } from "@/components/company/CompanyShiftBoard";
import { CompanyReviewsPanel } from "@/components/company/CompanyReviewsPanel";
import { CompanyOperationsPanel } from "@/components/company/CompanyOperationsPanel";
import {
  CompanyGoalsManager,
  CompanySynergiesCard,
  CompanyNotificationsCenter,
  CompanyInternalServicesLog,
} from "@/components/company-advanced";
import { useCompany, useCompanySubsidiaries } from "@/hooks/useCompanies";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useCompanyLabels, useUnlinkedOwnedLabels } from "@/hooks/useCompanyLabels";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useCompanyTransactions } from "@/hooks/useCompanyFinance";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FMPageSkeleton } from "@/components/fm/FMPageSkeleton";
import { COMPANY_TYPE_INFO } from "@/types/company";
import type { Company } from "@/types/company";
import { format } from "date-fns";

const CompanyDetailContent = () => {
  const { companyId } = useParams<{ companyId: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get("tab");
  const allowedTabs = ["overview", "structure", "empire", "labels", "employees", "jobs", "operations", "storefront", "analytics", "finances", "shares", "contracts", "events", "news", "rivalries", "rankings", "growth"];
  const [financeDialogOpen, setFinanceDialogOpen] = useState(false);
  const { userId, profileId } = useActiveProfile();
  const queryClient = useQueryClient();

  const { data: company, isLoading } = useCompany(companyId);
  const { data: subsidiaries = [], isLoading: subsLoading, isError: subsError } = useCompanySubsidiaries(
    company?.company_type === 'holding' ? companyId : undefined
  );
  const { data: labels = [], isPending: labelsLoading, isError: labelsError } = useCompanyLabels(companyId);
  const counts = useCompanySectionCounts(company?.id);
  const roster = useCompanyEmployeeRoster(company?.id);
  const storefront = useQuery({
    queryKey: ["company-storefront", company?.id, "section-summary"],
    enabled: !!company?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("company_storefront").select("total_customers_week, is_public").eq("company_id", company!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const rivalries = useQuery({
    queryKey: ["company-rivalries", company?.id, "section-count"],
    enabled: !!company?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase.from("company_rivalries").select("id", { count: "exact", head: true }).or(`company_a_id.eq.${company!.id},company_b_id.eq.${company!.id}`);
      if (error) throw error;
      return count;
    },
  });
  const ranking = useQuery({
    queryKey: ["company-market-rankings", company?.company_type, company?.id, "section-summary"],
    enabled: !!company?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("company_market_rankings").select("rank_position, period_start").eq("company_id", company!.id).order("period_start", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { data: unlinkedLabels = [] } = useUnlinkedOwnedLabels(profileId);
  const { data: transactions = [], isLoading: transactionsLoading, isError: transactionsError } = useCompanyTransactions(requestedTab === "finances" ? companyId : undefined);

  const linkLabelMutation = useMutation({
    mutationFn: async (labelId: string) => {
      if (!companyId) throw new Error("Missing company");
      const { error } = await (supabase as any).rpc("link_label_to_company", {
        p_label_id: labelId,
        p_company_id: companyId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Label linked to company");
      queryClient.invalidateQueries({ queryKey: ["company-labels", companyId] });
      queryClient.invalidateQueries({ queryKey: ["unlinked-owned-labels", profileId] });
      queryClient.invalidateQueries({ queryKey: ["company", companyId] });
    },
    onError: (e: Error) => toast.error(e.message || "Failed to link label"),
  });

  const formatCurrency = formatCompanyMoney;

  if (isLoading) {
    return (
      <FMPageScaffold title="Company" icon={Building2} backTo="/my-companies">
        <FMPageSkeleton kpiCount={4} actionCount={2} bodyBlocks={1} showTabs />
      </FMPageScaffold>
    );
  }

  if (!company) {
    return (
      <FMPageScaffold title="Company Not Found" icon={Building2} backTo="/my-companies">
        <Card>
          <CardContent className="py-12 text-center">
            <AlertTriangle className="h-10 w-10 mx-auto text-destructive mb-4" />
            <h3 className="text-lg font-semibold">Company Not Found</h3>
            <p className="text-muted-foreground mb-4">
              The company you're looking for doesn't exist or you don't have access.
            </p>
            <Button onClick={() => navigate("/my-companies")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Companies
            </Button>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  const typeInfo = COMPANY_TYPE_INFO[company.company_type];
  const isHolding = company.company_type === 'holding';
  const hasLabelsTab = isHolding || company.company_type === 'label' || labels.length > 0;
  const employeeValue = roster.isError ? "Unavailable" : roster.isPending ? "Loading…" : `${roster.data?.filter(employee => employee.status !== "terminated").length ?? 0} staff`;
  const networkValue = !isHolding ? company.parent_company?.name ?? "Independent company" : subsError ? "Unavailable" : subsLoading ? "Loading…" : `${subsidiaries.length} subsidiaries`;
  const activeTab = requestedTab && allowedTabs.includes(requestedTab) && (requestedTab !== 'structure' || isHolding) && (requestedTab !== 'labels' || hasLabelsTab) ? requestedTab : 'overview';
  const changeTab = (value: string) => { const next = new URLSearchParams(params); if (value === 'overview') next.delete('tab'); else next.set('tab', value); setParams(next, { replace: true }); };

  const handleCompanyClick = (c: Company) => {
    navigate(`/company/${c.id}`);
  };

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={company.name}
      subtitle={typeInfo.label}
      icon={Building2}
      backTo="/my-companies"
      headerActions={
        <div className="flex items-center gap-2">
          {company.is_bankrupt && (
            <Badge variant="destructive">Bankrupt</Badge>
          )}
          <CompanySettingsDialog company={company} />
          {isHolding && (
            <CreateCompanyDialog
              parentCompanyId={company.id}
              trigger={
                <Button size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Subsidiary
                </Button>
              }
            />
          )}
        </div>
      }
    >


      {uiV2Class && <CareerFinanceHeader eyebrow="Business / Operations" scene={companyScene(company.company_type)} title={company.name} description={`${typeInfo.label} · ${company.headquarters_city?.name ?? "Headquarters not set"} · ${company.status}`} metrics={[{label:"Recorded company balance",value:recordedCompanyMoney(company.balance)},{label:"Base weekly overhead",value:recordedCompanyMoney(company.weekly_operating_costs)},{label:"Roster",value:employeeValue},{label:"Ownership network",value:networkValue}]} />}
      {/* Main Content */}
      <Tabs value={activeTab} onValueChange={changeTab} className="space-y-4">
        <SummaryTabsList label="Company detail sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <SummaryTab tab="overview" title="Overview" icon={Building2} value={company.status} description={company.headquarters_city?.name ?? "Headquarters not set"} />
          <SummaryTab tab="finances" title="Finances" icon={Wallet} value={formatCurrency(company.balance)} description={`${formatCurrency(company.weekly_operating_costs)} base weekly overhead`} />
          {isHolding && <SummaryTab tab="structure" title="Structure" icon={Building2} value={networkValue} description="Subsidiaries and ownership" />}
          <SummaryTab tab="empire" title="Empire" icon={TrendingUp} value={networkValue} description="Your business network" />
          {hasLabelsTab && <SummaryTab tab="labels" title="Labels" icon={Disc} value={labelsError ? "Unavailable" : labelsLoading ? "Loading…" : `${labels.length} labels`} description={labels.length ? labels.slice(0, 2).map(label => label.name).join(" · ") : "Linked record labels"} />}
          <SummaryTab tab="employees" title="Employees" icon={Users} value={employeeValue} description="Active and on-leave roster · shifts" />
          <SummaryTab tab="jobs" title="Recruitment" icon={Briefcase} value={panelValue(counts.jobs, "vacancy adverts")} description="All advertised vacancies and applications" />
          <SummaryTab tab="operations" title="Operations" icon={Package} value={panelValue(counts.operations, "active products")} description={panelValue(counts.services, "active services")} />
          <SummaryTab tab="storefront" title="Storefront" icon={MapPin} value={storefront.isError ? "Unavailable" : storefront.isPending ? "Loading…" : storefront.data ? `${storefront.data.total_customers_week ?? 0} customers this week` : "Not configured"} description={storefront.data ? storefront.data.is_public ? "Public storefront" : "Private storefront" : "Customer-facing shop settings"} />
          <SummaryTab tab="analytics" title="Analytics" icon={BarChart3} value={company.reputation_score == null ? "Unavailable" : `${company.reputation_score} reputation`} description="Recorded industry standing" />
          <SummaryTab tab="shares" title="Shares" icon={DollarSign} value={panelValue(counts.shares, "shareholders")} description="Ownership and dividends" />
          <SummaryTab tab="contracts" title="Contracts" icon={Briefcase} value={panelValue(counts.contracts, "active contracts")} description="Current service agreements and offers" />
          <SummaryTab tab="events" title="Events" icon={Calendar} value={panelValue(counts.events, "events")} description="Recorded company timeline" />
          <SummaryTab tab="news" title="News" icon={Newspaper} value={panelValue(counts.news, "published updates")} description="Visible company news" />
          <SummaryTab tab="rivalries" title="Rivalries" icon={Swords} value={panelValue(rivalries, "rivalries")} description="Competing businesses" />
          <SummaryTab tab="rankings" title="Rankings" icon={Trophy} value={ranking.isError ? "Unavailable" : ranking.isPending ? "Loading…" : ranking.data ? `#${ranking.data.rank_position}` : "Not ranked yet"} description={ranking.data ? `Latest recorded period · ${ranking.data.period_start}` : "Market position"} />
          <SummaryTab tab="growth" title="Growth" icon={Sparkles} value={panelValue(counts.growth, "goals")} description="Company objectives and synergies" />
        </SummaryTabsList>

        {isHolding && (
          <TabsContent value="structure" className="space-y-4">
            <div className="grid gap-6 lg:grid-cols-2">
              <SubsidiaryTree
                holdingCompany={company}
                subsidiaries={subsidiaries}
                onCompanyClick={handleCompanyClick}
                onAddSubsidiary={() => {}}
              />
              
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Quick Actions</CardTitle>
                  <CardDescription>Manage your corporate structure</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <CreateCompanyDialog
                    parentCompanyId={company.id}
                    trigger={
                      <Button className="w-full justify-start" variant="outline">
                        <Plus className="h-4 w-4 mr-2" />
                        Create New Subsidiary
                        <ChevronRight className="h-4 w-4 ml-auto" />
                      </Button>
                    }
                  />
                  <TransferLabelDialog
                    holdingCompanies={[company]}
                    trigger={
                      <Button className="w-full justify-start" variant="outline">
                        <Disc className="h-4 w-4 mr-2" />
                        Transfer Existing Label
                        <ChevronRight className="h-4 w-4 ml-auto" />
                      </Button>
                    }
                  />
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        <TabsContent value="empire" className="space-y-4">
          <EmpireDashboard companyId={company.id} companyBalance={company.balance} />
        </TabsContent>

        <TabsContent value="overview" className="space-y-4">
          <section aria-label="Company overview" className="space-y-2">
            <h2 className="text-lg font-semibold">At a glance</h2>
            <OverviewGrid>
              <OverviewPanel title="Finances" icon={Wallet} value={formatCurrency(company.balance)} description={`Recorded balance · ${formatCurrency(company.weekly_operating_costs)} base weekly overhead`} onClick={() => changeTab("finances")} />
              <OverviewPanel title="Employees" icon={Users} value={employeeValue} description="Roster and shifts" onClick={() => changeTab("employees")} />
              <OverviewPanel title="Reputation" icon={TrendingUp} value={company.reputation_score ?? "Unavailable"} description="Industry standing and analytics" onClick={() => changeTab("analytics")} />
              <OverviewPanel title="Operations" icon={Package} value={panelValue(counts.operations, "active products")} description={panelValue(counts.services, "active services")} onClick={() => changeTab("operations")} />
              <OverviewPanel title="Recruitment" icon={Briefcase} value={panelValue(counts.jobs, "vacancy adverts")} description="Vacancies and applications" onClick={() => changeTab("jobs")} />
              <OverviewPanel title={isHolding ? "Company structure" : "Empire"} icon={Building2} value={networkValue} description="Ownership and business network" onClick={() => changeTab(isHolding ? "structure" : "empire")} />
            </OverviewGrid>
          </section>
          <Card>
            <CardHeader>
              <CardTitle>About</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted-foreground">Founded {format(new Date(company.founded_at), "MMM yyyy")}{company.headquarters_city ? ` · ${company.headquarters_city.name}, ${company.headquarters_city.country}` : ""}</p>
              {company.description ? (
                <p className="text-muted-foreground">{company.description}</p>
              ) : (
                <p className="text-muted-foreground italic">No description set.</p>
              )}
            </CardContent>
          </Card>

          {company.parent_company && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Parent Company</CardTitle>
              </CardHeader>
              <CardContent>
                <Button
                  variant="ghost"
                  className="w-full justify-start"
                  onClick={() => navigate(`/company/${company.parent_company!.id}`)}
                >
                  <Building2 className="h-4 w-4 mr-2 text-primary" />
                  {company.parent_company.name}
                  <ChevronRight className="h-4 w-4 ml-auto" />
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="labels" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Record Labels</CardTitle>
                <CardDescription>Labels owned by this company</CardDescription>
              </div>
              {isHolding && (
                <TransferLabelDialog
                  holdingCompanies={[company]}
                  trigger={
                    <Button variant="outline" size="sm">
                      <Plus className="h-4 w-4 mr-2" />
                      Add Label
                    </Button>
                  }
                />
              )}
            </CardHeader>
            <CardContent>
              {labels.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Disc className="h-10 w-10 mx-auto mb-3 opacity-50" />
                  <p>No labels under this company yet.</p>
                  {isHolding && (
                    <p className="text-sm mt-2">
                      Transfer an existing label or create a new one.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {labels.map((label) => (
                    <div
                      key={label.id}
                      className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-purple-500/10">
                          <Disc className="h-4 w-4 text-purple-500" />
                        </div>
                        <div>
                          <p className="font-medium">{label.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {label.headquarters_city || "No HQ"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`text-sm font-medium ${label.balance < 0 ? 'text-destructive' : ''}`}>
                          {formatCurrency(label.balance)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isHolding && unlinkedLabels.length > 0 && (
                <div className="mt-6 pt-4 border-t space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Your unlinked labels ({unlinkedLabels.length})
                  </p>
                  {unlinkedLabels.map((label) => (
                    <div key={label.id} className="flex items-center justify-between p-3 rounded-lg border border-dashed">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-purple-500/10">
                          <Disc className="h-4 w-4 text-purple-500" />
                        </div>
                        <div>
                          <p className="font-medium">{label.name}</p>
                          <p className="text-xs text-muted-foreground">{label.headquarters_city || "No HQ"}</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={linkLabelMutation.isPending}
                        onClick={() => linkLabelMutation.mutate(label.id)}
                      >
                        Link to company
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="employees" className="space-y-4">
          <PlayerStaffBonusCard companyId={company.id} />
          <CompanyEmployeeRoster companyId={company.id} isOwner={company.owner_id === userId} />
          <CompanyShiftBoard companyId={company.id} isOwner={company.owner_id === userId} />
        </TabsContent>



        <TabsContent value="jobs" className="space-y-4">
          <CompanyRecruitmentLifecycle
            companyId={company.id}
            companyName={company.name}
            companyType={company.company_type}
            headquartersCityId={company.headquarters_city_id}
          />
        </TabsContent>


        <TabsContent value="shares" className="space-y-4">
          <CompanySharesPanel companyId={company.id} isMajorityOwner={company.owner_id === userId} />
        </TabsContent>

        <TabsContent value="operations" className="space-y-4">
          <CompanyOperationsPanel companyId={company.id} isOwner={company.owner_id === userId} />
        </TabsContent>

        <TabsContent value="storefront" className="space-y-4">
          <CompanyStorefrontManager companyId={company.id} isOwner={company.owner_id === userId} />
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <CompanyAnalytics companyId={company.id} />
        </TabsContent>


        <TabsContent value="finances" className="space-y-4">
          <CompanyWeeklyFinancePanel companyId={company.id} />
          {/* Finance Actions */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Fund Management</CardTitle>
                <CardDescription>Deposit or withdraw company funds</CardDescription>
              </div>
              <Button onClick={() => setFinanceDialogOpen(true)}>
                <Wallet className="h-4 w-4 mr-2" />
                Manage Funds
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-sm text-muted-foreground">Recorded Company Balance</p>
                  <p className={`text-xl xl:text-2xl font-semibold tabular-nums break-words ${company.balance < 0 ? 'text-destructive' : 'text-emerald-500'}`}>
                    {formatCurrency(company.balance)}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-sm text-muted-foreground">Base Weekly Overhead</p>
                  <p className="text-xl xl:text-2xl font-semibold tabular-nums break-words text-amber-500">
                    -{formatCurrency(company.weekly_operating_costs)}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-sm text-muted-foreground">Recent Transactions (up to 50)</p>
                  <p className="text-xl xl:text-2xl font-semibold tabular-nums break-words">{transactionsLoading ? "Loading…" : transactionsError ? "Unavailable" : transactions.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tax Overview */}
          <CompanyTaxOverview companyId={company.id} companyBalance={company.balance} />
          
          {/* Finance Dialog */}
          <CompanyFinanceDialog
            open={financeDialogOpen}
            onOpenChange={setFinanceDialogOpen}
            companyId={company.id}
            companyName={company.name}
          />
        </TabsContent>

        <TabsContent value="contracts" className="space-y-4">
          <CompanyContractBoard companyId={company.id} />
        </TabsContent>

        <TabsContent value="events" className="space-y-4">
          <CompanyEventsTimeline companyId={company.id} />
        </TabsContent>

        <TabsContent value="news" className="space-y-4">
          <CompanyNewsFeed companyId={company.id} isOwner={company.owner_id === userId} />
        </TabsContent>

        <TabsContent value="rivalries" className="space-y-4">
          <CompanyRivalries companyId={company.id} />
        </TabsContent>

        <TabsContent value="rankings" className="space-y-4">
          <MarketRankings companyId={company.id} companyType={company.company_type} />
        </TabsContent>

        <TabsContent value="growth" className="space-y-4">
          <CompanyGoalsManager companyId={company.id} />
          <CompanySynergiesCard
            companyId={company.id}
            ownedBusinessTypes={[company.company_type, ...subsidiaries.map((s) => s.company_type)]}
          />
          <CompanyReviewsPanel companyId={company.id} isOwner={company.owner_id === userId} />
          <div className="grid gap-4 lg:grid-cols-2">
            <CompanyNotificationsCenter companyId={company.id} />
            <CompanyInternalServicesLog companyId={company.id} />
          </div>
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

const CompanyDetail = () => {
  return (
    <VipGate feature="Company management">
      <CompanyDetailContent />
    </VipGate>
  );
};

export default CompanyDetail;
