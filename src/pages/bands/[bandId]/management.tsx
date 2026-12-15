import { useState } from "react";
import { useParams, Navigate, useLocation } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BandRosterTab } from "@/components/bands/BandRosterTab";
import { BandRehearsalsTab } from "@/components/bands/BandRehearsalsTab";
import { BandFinancesTab } from "@/components/bands/BandFinancesTab";
import { BandContributionsTab } from "@/components/bands/BandContributionsTab";
import { BandObjectivesLineupsTab } from "@/components/bands/BandObjectivesLineupsTab";
import { BandRolesTab } from "@/components/bands/BandRolesTab";
import { PageLayout } from "@/components/ui/PageLayout";
import { PageHeader } from "@/components/ui/PageHeader";

const tabConfig = [
  { value: "roster", label: "Roster", description: "Manage members, roles, and leadership readiness." },
  { value: "rehearsals", label: "Rehearsals", description: "Oversee rehearsal cadence, attendance, costs, and preparation." },
  { value: "objectives-lineups", label: "Objectives & lineups", description: "Set shared goals, finalise gig lineups, and review chemistry/cohesion changes." },
  { value: "finances", label: "Finances", description: "Track band earnings, balance, and transactions." },
  { value: "contributions", label: "Contributions", description: "Review verified participation history and its source." },
  { value: "roles", label: "Roles & permissions", description: "Inspect leadership, responsibilities, risk levels, and approval foundations." },
] as const;

export default function BandManagementPage() {
  const { bandId } = useParams<{ bandId: string }>();
  const location = useLocation();

  const defaultTab = location.pathname.endsWith("/manage/roles") ? "roles" : "roster";
  const [selection, setSelection] = useState<{ path: string; tab: string } | null>(null);
  const activeTab = selection?.path === location.pathname ? selection.tab : defaultTab;
  const activeDescription = tabConfig.find(tab => tab.value === activeTab)?.description;

  if (!bandId) {
    return <Navigate to="/band" replace />;
  }

  return (
    <PageLayout>
      <PageHeader title="Band management" subtitle="Manage your members, rehearsals, lineups and finances." />

      <Tabs value={activeTab} onValueChange={(tab) => setSelection({ path: location.pathname, tab })} className="space-y-4">
        <TabsList aria-label="Band management sections" className="h-auto w-full flex-wrap justify-start gap-1">
          {tabConfig.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="px-3 py-2">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <p className="text-sm text-muted-foreground">{activeDescription}</p>

        <TabsContent value="roster" className="space-y-4">
          <BandRosterTab bandId={bandId} />
        </TabsContent>

        <TabsContent value="rehearsals" className="space-y-4">
          <BandRehearsalsTab bandId={bandId} />
        </TabsContent>

        <TabsContent value="objectives-lineups" className="space-y-4">
          <BandObjectivesLineupsTab bandId={bandId} />
        </TabsContent>

        <TabsContent value="finances" className="space-y-4">
          <BandFinancesTab bandId={bandId} />
        </TabsContent>

        <TabsContent value="contributions" className="space-y-4">
          <BandContributionsTab bandId={bandId} />
        </TabsContent>

        <TabsContent value="roles" className="space-y-4">
          <BandRolesTab bandId={bandId} />
        </TabsContent>
      </Tabs>
    </PageLayout>
  );
}
