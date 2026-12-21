import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Music, Users, Package, Wrench, DollarSign } from "lucide-react";
import { VipGate } from "@/components/company/VipGate";
import { useRehearsalStudio, useRehearsalRoomStaff, useRehearsalRoomEquipment, useRehearsalRoomUpgrades, useRehearsalRoomTransactions } from "@/hooks/useRehearsalStudioBusiness";
import { RehearsalStudioStaffManager, RehearsalStudioEquipmentManager, RehearsalStudioUpgradesManager } from "@/components/rehearsal-studio-business";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

export default function RehearsalStudioBusinessManagement() {
  const { studioId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useSectionTab("staff", ["staff","equipment","upgrades","finances"]);
  
  const { data: studio, isLoading } = useRehearsalStudio(studioId);
  const { data: staff, isLoading: staffLoading, isError: staffError } = useRehearsalRoomStaff(studio?.id);
  const { data: equipment, isLoading: equipmentLoading, isError: equipmentError } = useRehearsalRoomEquipment(studio?.id);
  const { data: upgrades, isLoading: upgradesLoading, isError: upgradesError } = useRehearsalRoomUpgrades(studio?.id);
  const { data: transactions, isLoading: transactionsLoading, isError: transactionsError, refetch: retryTransactions } = useRehearsalRoomTransactions(tab === "finances" ? studio?.id : undefined);
  
  // Calculate stats
  const totalRevenue = transactions?.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0) || 0;
  const totalExpenses = transactions?.filter(t => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0) || 0;
  
  if (isLoading) {
    return (
      <FMPageScaffold title="Rehearsal Studio" icon={Music} backTo="/hub/business">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </FMPageScaffold>
    );
  }

  if (!studio) {
    return (
      <FMPageScaffold title="Rehearsal Studio" icon={Music} backTo="/hub/business">
        <div className="text-center py-12">
          <Music className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Rehearsal Studio Not Found</h2>
          <p className="text-muted-foreground mb-4">The studio you're looking for doesn't exist.</p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </FMPageScaffold>
    );
  }
  
  return (
    <VipGate feature="Rehearsal Studio Business" description="Run a rehearsal studio.">
      <FMPageScaffold
        className={uiV2Class}
        title={studio.name}
        subtitle={`${studio.cities?.name}, ${studio.cities?.country} • $${studio.hourly_rate}/hr`}
        icon={Music}
        backTo="/hub/business"
      >

        {/* Stats Overview */}
{uiV2Class && <CareerFinanceHeader eyebrow="Business / Rehearsal studio" scene="rehearsal" title={studio.name} description="Manage rental equipment, employees, facilities and the recorded ledger." />}
<Tabs value={tab} onValueChange={setTab} className="space-y-3">
          <SummaryTabsList label="Management sections" className="grid-cols-2 lg:grid-cols-4">
            <SummaryTab tab="staff" title="Staff" icon={Users} value={staffError ? "Unavailable" : staffLoading ? "Loading…" : staff?.length ?? "Unavailable"} description="Employees" />
            <SummaryTab tab="equipment" title="Equipment" icon={Package} value={equipmentError ? "Unavailable" : equipmentLoading ? "Loading…" : equipment?.length ?? "Unavailable"} description="Rental equipment" />
            <SummaryTab tab="upgrades" title="Upgrades" icon={Wrench} value={upgradesError ? "Unavailable" : upgradesLoading ? "Loading…" : upgrades?.length ?? "Unavailable"} description="Installed upgrades" />
            <SummaryTab tab="finances" title="Finances" icon={DollarSign} value={transactionsError ? "Unavailable" : transactionsLoading ? "Loading…" : !transactions ? "View ledger" : "$" + (totalRevenue - totalExpenses).toLocaleString()} description="Net of loaded ledger entries" />
          </SummaryTabsList>
          
          <TabsContent value="staff">
            {studio?.id && <RehearsalStudioStaffManager roomId={studio.id} />}
          </TabsContent>
          
          <TabsContent value="equipment">
            {studio?.id && <RehearsalStudioEquipmentManager roomId={studio.id} />}
          </TabsContent>
          
          <TabsContent value="upgrades">
            {studio?.id && <RehearsalStudioUpgradesManager roomId={studio.id} />}
          </TabsContent>
          
          <TabsContent value="finances">
            <Card>
              <CardContent className="pt-6">
                {transactionsLoading ? <p role="status">Loading ledger…</p> : transactionsError ? <div role="alert">Ledger unavailable. <Button variant="outline" onClick={() => void retryTransactions()}>Retry</Button></div> : transactions && transactions.length > 0 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-primary/10 border border-primary/30 rounded-lg">
                        <p className="text-sm text-muted-foreground">Total Revenue</p>
                        <p className="text-2xl font-bold text-primary">${totalRevenue.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-lg">
                        <p className="text-sm text-muted-foreground">Total Expenses</p>
                        <p className="text-2xl font-bold text-destructive">${totalExpenses.toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <h4 className="font-medium">Recent Transactions</h4>
                      {transactions.slice(0, 10).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between p-2 border rounded">
                          <div>
                            <p className="text-sm font-medium capitalize">{tx.transaction_type.replace(/_/g, ' ')}</p>
                            <p className="text-xs text-muted-foreground">{tx.description || 'No description'}</p>
                          </div>
                          <span className={tx.amount >= 0 ? 'text-primary' : 'text-destructive'}>
                            {tx.amount >= 0 ? '+' : ''}${tx.amount.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <DollarSign className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No transactions yet</p>
                    <p className="text-sm">Revenue will appear here once bands book sessions</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </FMPageScaffold>
    </VipGate>
  );
}
