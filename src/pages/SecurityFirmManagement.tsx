import { useParams, useNavigate } from "react-router-dom";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Shield, TrendingUp, Star, Settings, Users, FileText } from "lucide-react";
import { useSecurityFirm } from "@/hooks/useSecurityFirm";
import { useCompany } from "@/hooks/useCompanies";
import { GuardRoster } from "@/components/security/GuardRoster";
import { ContractsList } from "@/components/security/ContractsList";
import { SecurityUpgradesManager } from "@/components/security/SecurityUpgradesManager";
import { LICENSE_LEVEL_NAMES, LICENSE_LEVEL_VENUE_CAPACITY, EQUIPMENT_QUALITY_NAMES } from "@/types/security";
import { VipGate } from "@/components/company/VipGate";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const SecurityFirmManagement = () => {
  const { companyId } = useParams<{ companyId: string }>();
  const navigate = useNavigate();
  const [tab, setTab] = useSectionTab("guards", ["guards", "contracts", "upgrades"]);
  const { data: company, isLoading: companyLoading } = useCompany(companyId);
  const { data: firm, isLoading: firmLoading } = useSecurityFirm(companyId);

  if (companyLoading || firmLoading) {
    return (
      <div className="container py-6">
        <p className="text-center text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!company || !firm) {
    return (
      <div className="container py-6">
        <p className="text-center text-muted-foreground">Security firm not found</p>
        <Button onClick={() => navigate(-1)} className="mx-auto mt-4 block">
          Go Back
        </Button>
      </div>
    );
  }

  return (
    <VipGate feature="Security Firm Management" description="Hire guards and win contracts.">
      <FMPageScaffold
        title={firm.name}
        subtitle={`Subsidiary of ${company.name}`}
        icon={Shield}
        backTo="/my-companies"
        backLabel="Back to Companies"
        headerActions={
          <Button variant="outline" size="sm" onClick={() => setTab("upgrades")}>
            <Settings className="h-4 w-4 mr-1" />
            Settings
          </Button>
        }
      >

        {/* Stats Overview */}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">License Level</p>
                  <p className="text-xl font-bold">{LICENSE_LEVEL_NAMES[firm.license_level]}</p>
                </div>
                <Badge variant="outline">Level {firm.license_level}</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Up to {LICENSE_LEVEL_VENUE_CAPACITY[firm.license_level].toLocaleString()} capacity
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Equipment</p>
                  <p className="text-xl font-bold">{EQUIPMENT_QUALITY_NAMES[firm.equipment_quality]}</p>
                </div>
                <Settings className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Quality tier {firm.equipment_quality}/5
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Reputation</p>
                  <p className="text-xl font-bold">{firm.reputation}</p>
                </div>
                <Star className="h-5 w-5 text-yellow-500" />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Build reputation through successful contracts
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                  <p className="text-xl font-bold">{firm.total_contracts_completed}</p>
                </div>
                <TrendingUp className="h-5 w-5 text-green-500" />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Total contracts completed
              </p>
            </CardContent>
          </Card>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="space-y-3">
          <SummaryTabsList label="Security firm sections" className="lg:grid-cols-3">
            <SummaryTab tab="guards" title="Guard roster" icon={Users} value={firm.max_guards} description="Maximum guards · manage staffing" />
            <SummaryTab tab="contracts" title="Contracts" icon={FileText} value={firm.total_contracts_completed ?? "Unavailable"} description="Completed contracts · manage current work" />
            <SummaryTab tab="upgrades" title="Settings & upgrades" icon={Settings} description="Licences and equipment" />
          </SummaryTabsList>
          <TabsContent value="guards"><GuardRoster firmId={firm.id} maxGuards={firm.max_guards} /></TabsContent>
          <TabsContent value="contracts"><ContractsList firmId={firm.id} /></TabsContent>
          <TabsContent value="upgrades"><section id="security-firm-upgrades" aria-label="Security firm settings and upgrades"><SecurityUpgradesManager firmId={firm.id} companyBalance={company.balance || 0} /></section></TabsContent>
        </Tabs>
      </FMPageScaffold>
    </VipGate>
  );
};

export default SecurityFirmManagement;
