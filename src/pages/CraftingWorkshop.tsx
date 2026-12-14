import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
      title="Crafting Workshop"
      subtitle="Build custom instruments from raw materials"
      icon={Hammer}
      backTo="/hub/business"
      headerActions={
        <div className="flex gap-2">
          <Badge variant="secondary" className="text-xs">{blueprints.length} Blueprints</Badge>
          <Badge variant="secondary" className="text-xs">{activeSessions.length} Active</Badge>
        </div>
      }
    >

      <Tabs defaultValue="workbench">
        <TabsList className="h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="workbench" className="min-h-9 text-xs">
            <Guitar className="w-3.5 h-3.5 mr-1" /> Workbench
          </TabsTrigger>
          <TabsTrigger value="blueprints" className="min-h-9 text-xs">
            <ScrollText className="w-3.5 h-3.5 mr-1" /> Blueprints
          </TabsTrigger>
          <TabsTrigger value="materials" className="min-h-9 text-xs">
            <Package className="w-3.5 h-3.5 mr-1" /> Materials
          </TabsTrigger>
          <TabsTrigger value="shop" className="min-h-9 text-xs">
            <ShoppingCart className="w-3.5 h-3.5 mr-1" /> Materials Shop
          </TabsTrigger>
          <TabsTrigger value="instrument-shop" className="min-h-9 text-xs">
            <Store className="w-3.5 h-3.5 mr-1" /> Instrument Shop
          </TabsTrigger>
          <TabsTrigger value="progress" className="min-h-9 text-xs">
            <Hammer className="w-3.5 h-3.5 mr-1" /> Active
            {activeSessions.length > 0 && (
              <Badge variant="destructive" className="ml-1 h-4 w-4 p-0 text-[10px] flex items-center justify-center rounded-full">
                {activeSessions.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="salvage" className="min-h-9 text-xs">
            <Recycle className="w-3.5 h-3.5 mr-1" /> Salvage
          </TabsTrigger>
          <TabsTrigger value="enchant" className="min-h-9 text-xs">
            <Sparkles className="w-3.5 h-3.5 mr-1" /> Enchant
          </TabsTrigger>
        </TabsList>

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
