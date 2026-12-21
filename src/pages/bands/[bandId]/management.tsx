import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { CalendarClock, ClipboardList, DollarSign, ShieldCheck, Target, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { uiV2Class } from "@/config/uiV2";
import { useParams, Navigate, useLocation } from "react-router-dom";
import { Tabs, TabsContent } from "@/components/ui/tabs";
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

const tabIcons = { roster: Users, rehearsals: CalendarClock, "objectives-lineups": Target, finances: DollarSign, contributions: ClipboardList, roles: ShieldCheck } as const;

export default function BandManagementPage() {
  const { bandId } = useParams<{ bandId: string }>();
  const location = useLocation();

  const defaultTab = location.pathname.endsWith("/manage/roles") ? "roles" : "roster";
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const activeTab = tabConfig.find(tab => tab.value === params.get("tab"))?.value ?? defaultTab;
  const selectTab = (tab: string) => {
    if (!tabConfig.some(item => item.value === tab)) return;
    if (tab === defaultTab) params.delete("tab");
    else params.set("tab", tab);
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash });
  };
  const activeDescription = tabConfig.find(tab => tab.value === activeTab)?.description;

  if (!bandId) {
    return <Navigate to="/band" replace />;
  }

  return (
    <PageLayout className={uiV2Class}>
      <PageHeader title="Band management" subtitle="Manage your members, rehearsals, lineups and finances." />

      <Tabs value={activeTab} onValueChange={selectTab} className="space-y-4">
        <SummaryTabsList label="Band management sections" className="grid-cols-2 lg:grid-cols-3">
          {tabConfig.map((tab) => (
            <SummaryTab key={tab.value} tab={tab.value} title={tab.label} icon={tabIcons[tab.value]} />
          ))}
        </SummaryTabsList>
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
