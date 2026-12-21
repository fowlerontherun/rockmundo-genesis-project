import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Mic, Users, Package, Wrench, DollarSign, MapPin, Star } from "lucide-react";
import { VipGate } from "@/components/company/VipGate";
import { 
  useRecordingStudioStaff, 
  useRecordingStudioTransactions,
  useRecordingStudioEquipment 
} from "@/hooks/useRecordingStudioBusiness";
import { 
  RecordingStudioEquipmentManager, 
  RecordingStudioUpgradesManager 
} from "@/components/recording-studio-business";
import { supabase } from "@/integrations/supabase/client";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

export default function RecordingStudioBusinessManagement() {
  const { studioId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useSectionTab("staff", ["staff","gear","upgrades","finances"]);
  
  // Try to fetch studio by ID first, then by company_id if it's a company's studio
  const { data: studio, isLoading: studioLoading } = useQuery({
    queryKey: ['recording-studio-business', studioId],
    queryFn: async () => {
      if (!studioId) return null;
      
      // First try to find by studio ID
      let { data, error } = await supabase
        .from('city_studios')
        .select(`
          *,
          cities:city_id(name, country),
          city_districts:district_id(name),
          companies:company_id(name)
        `)
        .eq('id', studioId)
        .single();
      
      // If not found, try to find by company_id
      if (error || !data) {
        const { data: studioByCompany, error: companyError } = await supabase
          .from('city_studios')
          .select(`
            *,
            cities:city_id(name, country),
            city_districts:district_id(name),
            companies:company_id(name)
          `)
          .eq('company_id', studioId)
          .single();
        
        if (companyError) throw companyError;
        return studioByCompany;
      }
      
      return data;
    },
    enabled: !!studioId,
  });

  const actualStudioId = studio?.id;

  const { data: staff, isLoading: staffLoading, isError: staffError, refetch: retryStaff } = useRecordingStudioStaff(actualStudioId);
  const { data: transactions, isLoading: transactionsLoading, isError: transactionsError, refetch: retryTransactions } = useRecordingStudioTransactions(tab === "finances" ? actualStudioId : undefined);
  const { data: equipment, isLoading: equipmentLoading, isError: equipmentError } = useRecordingStudioEquipment(actualStudioId);

  // Calculate stats
  const totalRevenue = transactions?.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0) || 0;
  const totalExpenses = transactions?.filter(t => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0) || 0;
  
  if (studioLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    );
  }

  if (!studio) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-12">
          <Mic className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Recording Studio Not Found</h2>
          <p className="text-muted-foreground mb-4">The studio you're looking for doesn't exist.</p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </div>
    );
  }
  
  return (
    <VipGate feature="Recording Studio Business" description="Run a recording studio.">
      <FMPageScaffold
        className={uiV2Class}
        title={studio.name}
        subtitle={`${studio.cities?.name}, ${studio.cities?.country}`}
        icon={Mic}
        backTo="/my-companies"
        backLabel="Back to Companies"
        headerActions={<Badge variant="outline">Quality: {studio.quality_rating}/100</Badge>}
      >

        {uiV2Class && <CareerFinanceHeader eyebrow="Business / Recording studio" scene="studio" title={studio.name} description="Manage engineers, equipment, upgrades and studio finances." metrics={[{label:"Quality",value:studio.quality_rating == null ? "—" : `${studio.quality_rating}/100`},{label:"Completed sessions",value:studio.total_sessions ?? "—"},{label:"Engineers",value:staffError || staffLoading ? "—" : staff?.length ?? "—"}]} /> }
        {/* Stats Overview */}
        <p className="text-sm text-muted-foreground">Hourly rate: {studio.hourly_rate == null ? "Unavailable" : "$" + studio.hourly_rate} · Completed sessions: {studio.total_sessions ?? "Unavailable"}</p>
        <Tabs value={tab} onValueChange={setTab} className="space-y-3">
          <SummaryTabsList label="Management sections" className="grid-cols-2 lg:grid-cols-4">
            <SummaryTab tab="staff" title="Engineers" icon={Users} value={staffError ? "Unavailable" : staffLoading ? "Loading…" : staff?.length ?? "Unavailable"} description="Engineers and crew" />
            <SummaryTab tab="gear" title="Gear" icon={Package} value={equipmentError ? "Unavailable" : equipmentLoading ? "Loading…" : equipment?.length ?? "Unavailable"} description="Studio equipment" />
            <SummaryTab tab="upgrades" title="Upgrades" icon={Wrench} description="Studio improvements" />
            <SummaryTab tab="finances" title="Finances" icon={DollarSign} value={studio.total_revenue == null ? "Unavailable" : "$" + studio.total_revenue.toLocaleString()} description="Recorded lifetime revenue" />
          </SummaryTabsList>
          
          <TabsContent value="staff">
            <Card>
              <CardContent className="pt-6">
                {staffLoading ? <p role="status">Loading engineers…</p> : staffError ? <div role="alert">Staff unavailable. <Button variant="outline" onClick={() => void retryStaff()}>Retry</Button></div> : staff && staff.length > 0 ? (
                  <div className="space-y-3">
                    {staff.map((member) => (
                      <div key={member.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div>
                          <p className="font-medium">{member.name}</p>
                          <p className="text-sm text-muted-foreground capitalize">
                            {member.role.replace(/_/g, ' ')}
                            {member.specialty && ` • ${member.specialty}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant="outline">Skill: {member.skill_level}%</Badge>
                          <span className="text-sm">${member.salary}/wk</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No engineers hired yet</p>
                    <p className="text-sm">Hire sound engineers to improve session quality</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="gear">
            {actualStudioId ? (
              <RecordingStudioEquipmentManager studioId={actualStudioId} />
            ) : (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center text-muted-foreground py-8">
                    <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>Studio not loaded</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
          
          <TabsContent value="upgrades">
            {actualStudioId ? (
              <RecordingStudioUpgradesManager studioId={actualStudioId} />
            ) : (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center text-muted-foreground py-8">
                    <Wrench className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>Studio not loaded</p>
                  </div>
                </CardContent>
              </Card>
            )}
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
                            <p className="text-xs text-muted-foreground">{tx.description || tx.band_name || 'No description'}</p>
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