import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Truck, Users, FileText, Wrench } from "lucide-react";
import { useLogisticsCompanyById } from "@/hooks/useLogisticsBusiness";
import { VipGate } from "@/components/company/VipGate";
import { LogisticsFleetManager, LogisticsDriversManager, LogisticsContractsManager, LogisticsUpgradesManager } from "@/components/logistics-business";
import { LICENSE_TIER_NAMES, LICENSE_TIER_FLEET_LIMITS, LICENSE_TIER_OPERATING_RADIUS } from "@/types/logistics-business";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

export default function LogisticsCompanyManagement() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useSectionTab("fleet", ["fleet","drivers","contracts","upgrades"]);
  
  // Use dual lookup hook - finds by id OR company_id
  const { data: company, isLoading } = useLogisticsCompanyById(companyId);
  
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
  
  if (!company) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-12">
          <Truck className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Logistics Company Not Found</h2>
          <p className="text-muted-foreground mb-4">The logistics company you're looking for doesn't exist.</p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </div>
    );
  }
  
  return (
    <VipGate feature="Logistics Company" description="Run a fleet and fulfill contracts.">
      <FMPageScaffold
        title={company.name}
        subtitle={`${company.specializations?.[0]?.replace('_', ' ') || 'General'} • ${LICENSE_TIER_NAMES[company.license_tier]}`}
        icon={Truck}
        backTo="/my-companies"
        backLabel="Back to Companies"
      >

        {/* Stats Overview */}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Fleet Capacity</p>
              <p className="text-xl font-bold">{LICENSE_TIER_FLEET_LIMITS[company.license_tier]}</p>
              <p className="text-xs text-muted-foreground mt-1">max vehicles</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">License Tier</p>
              <p className="text-xl font-bold">{company.license_tier}</p>
              <p className="text-xs text-muted-foreground mt-1">tier level</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Operating Radius</p>
              <p className="text-xl font-bold">{LICENSE_TIER_OPERATING_RADIUS[company.license_tier]}</p>
              <p className="text-xs text-muted-foreground mt-1">km range</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Reputation</p>
              <p className="text-xl font-bold">{company.reputation}/100</p>
              <p className="text-xs text-muted-foreground mt-1">reliability score</p>
            </CardContent>
          </Card>
        </div>
        
        <Tabs value={tab} onValueChange={setTab} className="space-y-3">
          <SummaryTabsList label="Management sections" className="grid-cols-2 lg:grid-cols-4">
            <SummaryTab tab="fleet" title="Fleet" icon={Truck} value={LICENSE_TIER_FLEET_LIMITS[company.license_tier]} description="Maximum vehicles · manage fleet" />
            <SummaryTab tab="drivers" title="Drivers" icon={Users} description="Driver roster" />
            <SummaryTab tab="contracts" title="Contracts" icon={FileText} description="Transport work" />
            <SummaryTab tab="upgrades" title="Upgrades" icon={Wrench} value={company.license_tier} description="Licence tier and operating range" />
          </SummaryTabsList>
          
          <TabsContent value="fleet">
            <LogisticsFleetManager logisticsCompanyId={company.id} fleetCapacity={LICENSE_TIER_FLEET_LIMITS[company.license_tier]} />
          </TabsContent>
          
          <TabsContent value="drivers">
            <LogisticsDriversManager logisticsCompanyId={company.id} />
          </TabsContent>
          
          <TabsContent value="contracts">
            <LogisticsContractsManager logisticsCompanyId={company.id} />
          </TabsContent>
          
          <TabsContent value="upgrades">
            <LogisticsUpgradesManager logisticsCompanyId={company.id} />
          </TabsContent>
        </Tabs>
      </FMPageScaffold>
    </VipGate>
  );
}
