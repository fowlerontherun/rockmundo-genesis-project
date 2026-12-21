import "@/components/fm/ui-v2.css";
import { ProductionWorkspaceHeader } from "@/components/music/ProductionWorkspaceHeader";
import { uiV2Class } from "@/config/uiV2";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Plus, Disc, BarChart3 } from "lucide-react";
import { MusicWorkflowNav } from "@/components/music/MusicWorkflowNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { CreateReleaseDialog } from "@/components/releases/CreateReleaseDialog";
import { MyReleasesTab } from "@/components/releases/MyReleasesTab";
import { ReleaseSalesTab } from "@/components/releases/ReleaseSalesTab";
import { useAutoReleaseManufacturing } from "@/hooks/useAutoReleaseManufacturing";
import { useTranslation } from "@/hooks/useTranslation";

export default function ReleaseManager() {
  const { profileId, userId: authUserId } = useActiveProfile();
  const { t } = useTranslation();
  const userId = profileId;
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get("tab");
  const validTabs = new Set(["releases", "sales"]);
  const currentTab = validTabs.has(tabParam ?? "") ? (tabParam as string) : "releases";

  const handleTabChange = (value: string) => {
    const nextTab = validTabs.has(value) ? value : "releases";
    const params = new URLSearchParams(searchParams);

    if (nextTab === "releases") {
      params.delete("tab");
    } else {
      params.set("tab", nextTab);
    }

    setSearchParams(params, { replace: true });
  };

  // Auto-check for completed manufacturing
  useAutoReleaseManufacturing(userId || null);

  if (!userId) {
    return (
      <div className="container mx-auto p-6">
        <p>{t('releases.pleaseLogin')}</p>
      </div>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={t('releases.title')}
      subtitle={t('releases.description')}
      icon={Disc}
      backTo="/hub/music"
      backLabel={t('releases.backToMusicHub')}
      headerActions={
        <Button onClick={() => setShowCreateDialog(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          {t('releases.newRelease')}
        </Button>
      }
    >
      <MusicWorkflowNav current="release" />
      {uiV2Class && <ProductionWorkspaceHeader kind="release" onPrimaryAction={() => setShowCreateDialog(true)} />}
      <Tabs value={currentTab} onValueChange={handleTabChange} className="w-full">
        <SummaryTabsList label="Release management sections">
          <SummaryTab tab="releases" title={t('releases.myReleases')} icon={Disc} description="Manage releases, manufacturing and distribution" />
          <SummaryTab tab="sales" title={t('releases.salesRevenue')} icon={BarChart3} description="Review sales and revenue breakdowns" />
        </SummaryTabsList>

        <TabsContent value="releases" className="mt-3">
          <MyReleasesTab userId={userId} authUserId={authUserId} onCreateRelease={() => setShowCreateDialog(true)} />
        </TabsContent>

        <TabsContent value="sales" className="mt-3">
          <ReleaseSalesTab userId={userId} authUserId={authUserId} />
        </TabsContent>
      </Tabs>

      <CreateReleaseDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        userId={userId}
      />
    </FMPageScaffold>
  );
}
