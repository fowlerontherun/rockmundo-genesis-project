import { formatCompanyMoney } from "@/lib/companyFinancePresentation";
import { LabelSuggestionsPanel } from '@/features/support-bands/LabelSuggestionsPanel';
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  ArrowLeft, Disc, Users, FileText, DollarSign, Music, Crown,
  Megaphone, Star, TrendingUp, Globe2, Building2, Search, Workflow, BarChart3,
} from "lucide-react";
import { LabelTierBadge, calculateLabelTier } from "@/components/labels/LabelTierBadge";
import { ScoutReportsPanel } from "@/components/labels/management/ScoutReportsPanel";
import { ArtistDevelopmentTracker } from "@/components/labels/management/ArtistDevelopmentTracker";
import { LabelGenreExpertise } from "@/components/labels/management/LabelGenreExpertise";
import { supabase } from "@/integrations/supabase/client";
import { VipGate } from "@/components/company/VipGate";
import { LabelRosterTab } from "@/components/labels/management/LabelRosterTab";
import { LabelDemosTab } from "@/components/labels/management/LabelDemosTab";
import { LabelContractsTab } from "@/components/labels/management/LabelContractsTab";
import { LabelReleasesTab } from "@/components/labels/management/LabelReleasesTab";
import { LabelStaffTab } from "@/components/labels/management/LabelStaffTab";
import { LabelFinanceTab } from "@/components/labels/management/LabelFinanceTab";
import { LabelMarketingBudgetCard } from "@/components/labels/management/LabelMarketingBudgetCard";
import { LabelCampaignStrategyCard } from "@/components/labels/management/LabelCampaignStrategyCard";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { cn } from "@/lib/utils";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

function useLabelByIdOrCompanyId(idOrCompanyId: string | undefined) {
  return useQuery({
    queryKey: ['label-management', idOrCompanyId],
    queryFn: async () => {
      if (!idOrCompanyId) return null;
      
      const { data, error } = await supabase
        .from('labels')
        .select(`
          *,
          cities:headquarters_city_id(name, country),
          companies!labels_company_id_fkey(owner_id, balance)
        `)
        .or(`id.eq.${idOrCompanyId},company_id.eq.${idOrCompanyId}`)
        .limit(1)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    },
    enabled: !!idOrCompanyId,
  });
}

function useLabelDemoCount(labelId: string | undefined) {
  return useQuery({
    queryKey: ['label-demo-count', labelId],
    queryFn: async () => {
      if (!labelId) return 0;
      const { count, error } = await supabase
        .from('demo_submissions')
        .select('*', { count: 'exact', head: true })
        .eq('label_id', labelId)
        .eq('status', 'pending');
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!labelId,
  });
}

function usePendingContractCount(labelId: string | undefined) {
  return useQuery({
    queryKey: ['label-pending-contract-count', labelId],
    queryFn: async () => {
      if (!labelId) return 0;
      const { count, error } = await supabase
        .from('artist_label_contracts')
        .select('*', { count: 'exact', head: true })
        .eq('label_id', labelId)
        .eq('status', 'offered');
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!labelId,
  });
}

function useLabelOverviewStats(labelId: string | undefined) {
  return useQuery({
    queryKey: ['label-overview-stats', labelId],
    queryFn: async () => {
      if (!labelId) return null;
      const { data, error } = await (supabase as any).rpc('get_label_management_stats', {
        p_label_id: labelId,
      });
      if (error) throw error;
      return {
        activeArtists: Number(data?.active_artists ?? 0),
        totalReleases: Number(data?.total_releases ?? 0),
        releasedCount: Number(data?.released_count ?? 0),
        totalUnits: Number(data?.total_units ?? 0),
        labelRevenue: Number(data?.label_revenue ?? 0),
        grossReleaseRevenue: Number(data?.gross_release_revenue ?? 0),
        totalExpenses: Number(data?.total_expenses ?? 0),
        netProfit: Number(data?.net_profit ?? 0),
        marketingSpend: Number(data?.marketing_spend ?? 0),
        advancesPaid: Number(data?.advances_paid ?? 0),
        overhead: Number(data?.overhead ?? 0),
        staffCount: Number(data?.staff_count ?? 0),
      };
    },
    enabled: !!labelId,
  });
}

export default function LabelManagement() {
  const { labelId } = useParams();
  const navigate = useNavigate();
  const { profileId } = useActiveProfile();
  
  const { data: label, isLoading } = useLabelByIdOrCompanyId(labelId);
  const { data: pendingDemoCount = 0, isError: demoCountError } = useLabelDemoCount(label?.id);
  const { data: pendingContractCount = 0, isError: contractCountError } = usePendingContractCount(label?.id);
  const { data: stats } = useLabelOverviewStats(label?.id);
  
  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    );
  }
  
  if (!label) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-12">
          <Disc className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Record Label Not Found</h2>
          <p className="text-muted-foreground mb-4">The record label you're looking for doesn't exist or you don't have access.</p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </div>
    );
  }
  
  const isDirectOwner = label.owner_id && profileId && label.owner_id === profileId;
  const isCompanyOwner = label.companies?.owner_id === profileId;
  const isPlayerOwned = isDirectOwner || isCompanyOwner;
  const city = label.cities as any;

  const getHealthColor = () => {
    if (label.is_bankrupt) return "text-destructive";
    if (label.balance < 0) return "text-destructive";
    if (label.balance < 100_000) return "text-amber-500";
    return "text-emerald-500";
  };

  const getReputationTier = (rep: number) => {
    if (rep >= 80) return { label: "Legendary", color: "text-amber-400" };
    if (rep >= 60) return { label: "Major", color: "text-purple-400" };
    if (rep >= 40) return { label: "Established", color: "text-blue-400" };
    if (rep >= 20) return { label: "Growing", color: "text-emerald-400" };
    return { label: "Indie", color: "text-muted-foreground" };
  };

  const repTier = getReputationTier(label.reputation_score || 0);
  const calculatedLabelTier = calculateLabelTier(
    Number(label.reputation_score || 0),
    stats?.activeArtists ?? 0,
    stats?.labelRevenue ?? 0,
  );
  
  return (
    <VipGate feature="Record Label" description="Sign artists and oversee releases.">
      <FMPageScaffold
        title={label.name}
        subtitle={`${label.genre_focus?.length ? label.genre_focus.join(', ') : 'Record label'}${city?.name ? ` • ${city.name}, ${city.country}` : ''}`}
        icon={Disc}
        backTo="/labels"
        backLabel="Back to Labels"
        headerActions={
          <>
            {isPlayerOwned && <Crown className="h-4 w-4 text-warning shrink-0" />}
            <Badge variant="outline" className={cn("text-[10px] shrink-0", repTier.color)}>
              <Star className="h-3 w-3 mr-0.5" />
              {repTier.label} ({label.reputation_score || 0})
            </Badge>
            <LabelTierBadge tier={calculatedLabelTier} />
          </>
        }
      >
        {(demoCountError || contractCountError) && <div role="alert" className="rounded border border-destructive p-3 text-sm text-destructive">Pending demo or contract totals could not be verified. Refresh to retry.</div>}
        <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
          {label.genre_focus?.length > 0 && (
            <span className="flex items-center gap-1">
              <Music className="h-3 w-3" />
              {label.genre_focus.join(', ')}
            </span>
          )}
          {city?.name && (
            <span className="flex items-center gap-1">
              <Globe2 className="h-3 w-3" />
              {city.name}, {city.country}
            </span>
          )}
        </div>

        {label.company_id && label.companies && (
          <Card>
            <CardContent className="p-3 text-sm space-y-1">
              <p>Linked company recorded balance: <strong>{formatCompanyMoney(Number(label.companies.balance))}</strong></p>
              <p className="text-muted-foreground">The label balance and company balance are separate records. Do not add them together or treat them as interchangeable.</p>
              {Math.round(Number(label.companies.balance) * 100) !== Math.round(Number(label.balance) * 100) && (
                <p role="status" className="text-amber-500">Balances differ; reconciliation is required.</p>
              )}
            </CardContent>
          </Card>
        )}
        {/* Overview Stats Bar */}
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          <Card className="bg-card/60">
            <CardContent className="p-2.5 text-center">
              <DollarSign className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
              <p className={cn("text-sm font-bold tabular-nums", getHealthColor())}>
                {formatCompanyMoney(Number(label.balance || 0))}
              </p>
              <p className="text-[10px] text-muted-foreground">Label balance</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60">
            <CardContent className="p-2.5 text-center">
              <Users className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
              <p className="text-sm font-bold">{stats?.activeArtists ?? 0} / {label.roster_slot_capacity || 5}</p>
              <p className="text-[10px] text-muted-foreground">Artists</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60">
            <CardContent className="p-2.5 text-center">
              <Disc className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
              <p className="text-sm font-bold">{stats?.releasedCount ?? 0}</p>
              <p className="text-[10px] text-muted-foreground">Released</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60">
            <CardContent className="p-2.5 text-center">
              <TrendingUp className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
              <p className="text-sm font-bold tabular-nums">{(stats?.totalUnits ?? 0).toLocaleString()}</p>
              <p className="text-[10px] text-muted-foreground">Units Sold</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60">
            <CardContent className="p-2.5 text-center">
              <DollarSign className="h-3.5 w-3.5 mx-auto mb-0.5 text-emerald-500" />
              <p className="text-sm font-bold tabular-nums text-emerald-500">${(stats?.labelRevenue ?? 0).toLocaleString()}</p>
              <p className="text-[10px] text-muted-foreground">Label Revenue</p>
            </CardContent>
          </Card>
          <Card className="bg-card/60">
            <CardContent className="p-2.5 text-center">
              <Building2 className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
              <p className="text-sm font-bold">{stats?.staffCount ?? 0}</p>
              <p className="text-[10px] text-muted-foreground">Staff</p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="roster" className="space-y-4">
          <ScrollArea className="w-full">
            <TabsList className="inline-flex w-auto min-w-full">
              <TabsTrigger value="roster" className="flex items-center gap-1 text-xs">
                <Users className="h-3.5 w-3.5" />
                Roster
              </TabsTrigger>
              <TabsTrigger value="demos" className="flex items-center gap-1 text-xs">
                <Music className="h-3.5 w-3.5" />
                Demos
                {pendingDemoCount > 0 && (
                  <span className="ml-0.5 bg-destructive text-destructive-foreground text-[9px] px-1 py-0 rounded-full leading-tight">
                    {pendingDemoCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="contracts" className="flex items-center gap-1 text-xs">
                <FileText className="h-3.5 w-3.5" />
                Contracts
                {pendingContractCount > 0 && (
                  <span className="ml-0.5 bg-amber-500 text-amber-950 text-[9px] px-1 py-0 rounded-full leading-tight">
                    {pendingContractCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="releases" className="flex items-center gap-1 text-xs">
                <Disc className="h-3.5 w-3.5" />
                Releases
              </TabsTrigger>
              <TabsTrigger value="marketing" className="flex items-center gap-1 text-xs">
                <Megaphone className="h-3.5 w-3.5" />
                Marketing
              </TabsTrigger>
              <TabsTrigger value="staff" className="flex items-center gap-1 text-xs">
                <Building2 className="h-3.5 w-3.5" />
                Staff
              </TabsTrigger>
              <TabsTrigger value="finances" className="flex items-center gap-1 text-xs">
                <DollarSign className="h-3.5 w-3.5" />
                Finances
              </TabsTrigger>
              <TabsTrigger value="scouts" className="flex items-center gap-1 text-xs">
                <Search className="h-3.5 w-3.5" />
                Scouts
              </TabsTrigger>
              <TabsTrigger value="development" className="flex items-center gap-1 text-xs">
                <Workflow className="h-3.5 w-3.5" />
                Development
              </TabsTrigger>
              <TabsTrigger value="genre" className="flex items-center gap-1 text-xs">
                <BarChart3 className="h-3.5 w-3.5" />
                Genre
              </TabsTrigger>
            </TabsList>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
          
          <TabsContent value="roster" className="space-y-4">
            {isPlayerOwned && <LabelSuggestionsPanel key={label.id} labelId={label.id} />}
            <LabelRosterTab labelId={label.id} rosterCapacity={label.roster_slot_capacity || 5} labelReputation={label.reputation_score || 0} />
          </TabsContent>
          
          <TabsContent value="demos">
            <LabelDemosTab 
              labelId={label.id} 
              labelReputation={label.reputation_score || 0}
              genreFocus={label.genre_focus}
              isPlayerOwned={!!isPlayerOwned}
            />
          </TabsContent>
          
          <TabsContent value="contracts">
            <LabelContractsTab labelId={label.id} />
          </TabsContent>

          <TabsContent value="releases">
            <LabelReleasesTab labelId={label.id} />
          </TabsContent>

          <TabsContent value="marketing" className="space-y-4">
            <LabelMarketingBudgetCard labelId={label.id} labelBalance={label.balance} />
            <LabelCampaignStrategyCard labelId={label.id} />
          </TabsContent>

          <TabsContent value="staff">
            <LabelStaffTab labelId={label.id} labelBalance={label.balance} />
          </TabsContent>
          
          <TabsContent value="finances">
            <LabelFinanceTab 
              labelId={label.id} 
              labelBalance={label.balance}
              isBankrupt={label.is_bankrupt}
              balanceWentNegativeAt={label.balance_went_negative_at}
            />
          </TabsContent>

          <TabsContent value="scouts">
            <ScoutReportsPanel labelId={label.id} />
          </TabsContent>

          <TabsContent value="development">
            <ArtistDevelopmentTracker labelId={label.id} />
          </TabsContent>

          <TabsContent value="genre">
            <LabelGenreExpertise labelId={label.id} />
          </TabsContent>
        </Tabs>
      </FMPageScaffold>
    </VipGate>
  );
}
