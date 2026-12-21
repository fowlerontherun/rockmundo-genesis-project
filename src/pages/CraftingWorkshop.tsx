import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { craftingSessionCounts } from "@/components/company/businessPresentation";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { useState } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Guitar, Hammer, Package, ScrollText, Recycle, ShoppingCart, Sparkles, Store } from "lucide-react";
import { useCraftingSystem } from "@/hooks/useCraftingSystem";
import { usePlayerEquipment } from "@/hooks/usePlayerEquipment";
import { CraftingRecipeCard } from "@/components/crafting/CraftingRecipeCard";
import { MaterialInventory } from "@/components/crafting/MaterialInventory";
import { CraftingProgress } from "@/components/crafting/CraftingProgress";
import { SalvagePanel } from "@/components/crafting/SalvagePanel";
import { CraftedItemReveal } from "@/components/crafting/CraftedItemReveal";
import { EnchantmentPanel } from "@/components/crafting/EnchantmentPanel";
import { LuthieryWorkbench } from "@/components/crafting/LuthieryWorkbench";
import { LuthieryShopPanel } from "@/components/crafting/LuthieryShopPanel";
import { SkillSystemProvider } from "@/hooks/SkillSystemProvider";

import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const CraftingWorkshopInner = () => {
  const [sectionTab, setSectionTab] = useSectionTab("workbench", ["workbench", "blueprints", "materials", "shop", "instrument-shop", "progress", "salvage", "enchant"]);
  const {
    materialsCatalog,
    playerMaterials,
    recipes,
    blueprints,
    sessions,
    isLoading,
    purchaseMaterial,
    isPurchasing,
    startCrafting,
    isCrafting,
    collectCraft,
    isCollecting,
    craftCustomLuthieryInstrument,
    isCraftingCustomLuthiery,
    salvageEquipment,
    isSalvaging,
  } = useCraftingSystem();

  const { data: equipmentData } = usePlayerEquipment();
  const equipment = equipmentData?.items || [];

  const [revealData, setRevealData] = useState<{
    open: boolean;
    recipeName: string;
    sourceId: string;
    qualityRoll: number;
    bonusStats: Record<string, number> | null;
  }>({ open: false, recipeName: "", sourceId: "", qualityRoll: 0, bonusStats: null });

  const unlockedRecipeIds = new Set(blueprints.map((b) => b.recipe_id));
  const activeSessions = sessions.filter((s) => s.status === "in_progress" || s.status === "completed");

  const handleCollect = (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    collectCraft(sessionId, {
      onSuccess: (result: any) => {
        setRevealData({
          open: true,
          recipeName: session?.recipe?.name || "Crafted Item",
          sourceId: sessionId,
          qualityRoll: result.qualityRoll,
          bonusStats: result.bonusStats,
        });
      },
    });
  };

  if (isLoading) {
    return (
      <FMPageScaffold title="Crafting Workshop" subtitle="Build custom instruments from raw materials" icon={Hammer} backTo="/hub/business">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Crafting Workshop"
      subtitle="Build custom instruments from raw materials"
      icon={Hammer}
      backTo="/hub/business"
      headerActions={
        <div className="flex gap-2">
          <Badge variant="secondary" className="text-xs">{blueprints.length} Blueprints</Badge>
          <Badge variant="secondary" className="text-xs">{activeSessions.length} {uiV2Class ? "Builds / collections" : "Active"}</Badge>
        </div>
      }
    >

      {uiV2Class && <CareerFinanceHeader eyebrow="Crafting / Luthiery" scene="workshop" title="Instrument workshop" description="Design, build and finish instruments with existing materials, blueprints and workbench controls." metrics={craftingSessionCounts(sessions)} links={[{label:"Luthier career",to:"/luthier"}]} />}
      <Tabs value={sectionTab} onValueChange={setSectionTab}>
        <SummaryTabsList label="Workshop sections" className="grid-cols-2 md:grid-cols-4">
          <SummaryTab tab="workbench" title="Workbench" icon={Guitar} />
          <SummaryTab tab="blueprints" title="Blueprints" icon={ScrollText} />
          <SummaryTab tab="materials" title="Materials" icon={Package} />
          <SummaryTab tab="shop" title="Materials shop" icon={ShoppingCart} />
          <SummaryTab tab="instrument-shop" title="Instrument shop" icon={Store} />
          <SummaryTab tab="progress" title={uiV2Class ? "Builds & collection" : "Active builds"} icon={Hammer} value={activeSessions.length > 0 ? activeSessions.length : undefined} />
          <SummaryTab tab="salvage" title="Salvage" icon={Recycle} />
          <SummaryTab tab="enchant" title="Enchant" icon={Sparkles} />
        </SummaryTabsList>

        <TabsContent value="workbench">
          <LuthieryWorkbench
            materialsCatalog={materialsCatalog}
            playerMaterials={playerMaterials}
            isCrafting={isCraftingCustomLuthiery}
            onCraft={(selection, idempotencyKey) =>
              craftCustomLuthieryInstrument({ selection, idempotencyKey })
            }
            onCrafted={(result) =>
              setRevealData({
                open: true,
                recipeName: result.instrumentName,
                sourceId: result.playerEquipmentId,
                qualityRoll: result.finalQuality,
                bonusStats: result.finalStats,
              })
            }
          />
        </TabsContent>

        <TabsContent value="blueprints">
          {recipes.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No recipes available yet. Check back soon!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recipes.map((recipe) => (
                <CraftingRecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  materialsCatalog={materialsCatalog}
                  playerMaterials={playerMaterials}
                  isUnlocked={unlockedRecipeIds.has(recipe.id)}
                  onCraft={(recipeId) => startCrafting({ recipeId })}
                  isCrafting={isCrafting}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="materials">
          <MaterialInventory
            materialsCatalog={materialsCatalog}
            playerMaterials={playerMaterials}
            onPurchase={(_id, _qty) => {}}
            isPurchasing={false}
            mode="inventory"
          />
        </TabsContent>

        <TabsContent value="shop">
          <MaterialInventory
            materialsCatalog={materialsCatalog}
            playerMaterials={playerMaterials}
            onPurchase={(materialId, quantity) => purchaseMaterial({ materialId, quantity })}
            isPurchasing={isPurchasing}
            mode="shop"
          />
        </TabsContent>

        <TabsContent value="instrument-shop">
          <LuthieryShopPanel />
        </TabsContent>

        <TabsContent value="progress">
          <CraftingProgress
            sessions={sessions}
            onCollect={handleCollect}
            isCollecting={isCollecting}
          />
        </TabsContent>

        <TabsContent value="salvage">
          <SalvagePanel
            equipment={equipment}
            materialsCatalog={materialsCatalog}
            onSalvage={(equipmentId) => salvageEquipment({ equipmentId })}
            isSalvaging={isSalvaging}
          />
        </TabsContent>

        <TabsContent value="enchant">
          <EnchantmentPanel />
        </TabsContent>
      </Tabs>

      <CraftedItemReveal
        open={revealData.open}
        onClose={() => setRevealData((prev) => ({ ...prev, open: false }))}
        recipeName={revealData.recipeName}
        sourceId={revealData.sourceId}
        qualityRoll={revealData.qualityRoll}
        bonusStats={revealData.bonusStats}
      />
    </FMPageScaffold>
  );
};

const CraftingWorkshop = () => (
  <SkillSystemProvider>
    <CraftingWorkshopInner />
  </SkillSystemProvider>
);

export default CraftingWorkshop;
