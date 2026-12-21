import { uiV2Class } from "@/config/uiV2";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShoppingCart } from "lucide-react";
import type { CraftingMaterial, PlayerCraftingMaterial } from "@/hooks/useCraftingSystem";

const RARITY_COLORS: Record<string, string> = {
  common: "bg-muted text-muted-foreground",
  uncommon: "bg-green-500/20 text-green-400 border-green-500/30",
  rare: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  epic: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  legendary: "bg-amber-500/20 text-amber-300 border-amber-500/30",
};

const CATEGORY_EMOJI: Record<string, string> = {
  wood: "🪵",
  electronics: "⚡",
  hardware: "🔩",
  strings: "🎸",
  finish: "🎨",
  pedal_components: "🎛️",
  amp_components: "🔊",
};

interface MaterialInventoryProps {
  materialsCatalog: CraftingMaterial[];
  playerMaterials: PlayerCraftingMaterial[];
  onPurchase: (materialId: string, quantity: number) => void;
  isPurchasing: boolean;
  mode?: "inventory" | "shop";
}

export const MaterialInventory = ({
  materialsCatalog,
  playerMaterials,
  onPurchase,
  isPurchasing,
  mode = "inventory",
}: MaterialInventoryProps) => {
  const categories = Array.from(new Set(materialsCatalog.map(material => material.category))).sort();
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<number | "all">("all");
  const [purchaseQuantities, setPurchaseQuantities] = useState<Record<string, number>>({});

  const availableMaterials = mode === "inventory"
    ? materialsCatalog.filter((m) => playerMaterials.some((pm) => pm.material_id === m.id && pm.quantity > 0))
    : materialsCatalog;
  const displayMaterials = availableMaterials.filter((material) =>
    (tierFilter === "all" || material.quality_tier === tierFilter) && (!uiV2Class || [material.name, material.category.replace(/_/g, " "), material.rarity].some(value => value.toLowerCase().includes(search.trim().toLowerCase())))
  );

  if (mode === "inventory" && availableMaterials.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <p className="text-sm">No materials in inventory yet.</p>
        <p className="text-xs mt-1">Purchase materials from the Shop tab or earn them from gigs!</p>
      </div>
    );
  }

  return (
    <div className={uiV2Class ? "min-w-0 space-y-2" : "space-y-4"}>
      {uiV2Class && <div className="flex flex-wrap items-end gap-2"><div className="min-w-0 flex-1"><label htmlFor="material-search" className="text-xs font-medium">Find materials</label><Input id="material-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, category or rarity" /></div><Button size="sm" variant="outline" onClick={() => {setSearch("");setTierFilter("all");}}>Clear filters</Button><p className="w-full text-xs text-muted-foreground">{displayMaterials.length} matching materials</p></div>}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 p-3">
        <div className="mr-2">
          <p className="text-xs font-medium">Material tier</p>
          <p className="text-[10px] text-muted-foreground">Filter by quality tier.</p>
        </div>
        {(["all", 1, 2, 3, 4, 5] as const).map((tier) => (
          <Button
            key={tier}
            type="button"
            size="sm"
            variant={tierFilter === tier ? "default" : "outline"}
            aria-pressed={tierFilter === tier}
            onClick={() => setTierFilter(tier)}
          >
            {tier === "all" ? "All tiers" : `Tier ${tier}`}
          </Button>
        ))}
      </div>

      {displayMaterials.length === 0 && (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          {uiV2Class ? "No materials match these filters." : "No materials match this tier."}
        </div>
      )}

      {categories.map((cat) => {
        const catMaterials = displayMaterials.filter((m) => m.category === cat);
        if (catMaterials.length === 0) return null;

        return (
          <div key={cat}>
            <h3 className="text-sm font-semibold mb-2 capitalize flex items-center gap-1.5">
              {CATEGORY_EMOJI[cat]} {cat.replace(/_/g, " ")}
            </h3>
            <div className={uiV2Class ? "grid grid-cols-1 gap-1" : "grid grid-cols-1 sm:grid-cols-2 gap-2"}>
              {catMaterials.map((mat) => {
                const owned = playerMaterials.find((pm) => pm.material_id === mat.id);
                const qty = owned?.quantity || 0;

                return (
                  <Card key={mat.id} className={uiV2Class ? "rm-game-panel min-w-0 border-border/50" : "border-border/50"}>
                    <CardContent className={uiV2Class ? "flex flex-wrap items-center justify-between gap-2 p-2" : "p-3 flex items-center justify-between gap-2"}>
                      <div className="flex-1 min-w-0">
                        <div className={uiV2Class ? "flex flex-wrap items-center gap-1" : "flex items-center gap-2"}>
                          <span className={uiV2Class ? "text-sm font-medium break-words" : "text-sm font-medium truncate"}>{mat.name}</span>
                          <Badge className={RARITY_COLORS[mat.rarity] || RARITY_COLORS.common} variant="outline">
                            {mat.rarity}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            Tier {mat.quality_tier}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{mat.description}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {mode === "inventory" ? (
                          <Badge variant="secondary" className="text-xs">×{qty}</Badge>
                        ) : (
                          <>
                            <span className="text-xs text-muted-foreground">${mat.base_cost}</span>
                            {qty > 0 && <Badge variant="secondary" className="text-xs">×{qty}</Badge>}
                            <input type="number" aria-label={`Quantity of ${mat.name} to purchase`} min={1} max={99} step={1} value={purchaseQuantities[mat.id] ?? 1} onChange={(event) => setPurchaseQuantities(previous => ({ ...previous, [mat.id]: Number(event.target.value) }))} className="h-7 w-14 rounded border bg-background px-1 text-sm" />
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPurchasing || !Number.isSafeInteger(purchaseQuantities[mat.id] ?? 1) || (purchaseQuantities[mat.id] ?? 1) < 1 || (purchaseQuantities[mat.id] ?? 1) > 99}
                              onClick={() => onPurchase(mat.id, purchaseQuantities[mat.id] ?? 1)}
                              aria-label={uiV2Class ? `Purchase ${mat.name}` : undefined}
                              className="h-7 px-2"
                            >
                              <ShoppingCart className="w-3 h-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
