import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEquipmentStore } from "@/hooks/useEquipmentStore";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { getGearImage } from "@/utils/gearImages";
import { ShoppingCart, Package, Wrench } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const EnhancedEquipmentStore = () => {
  const { profileId } = useActiveProfile();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "inventory" ? "inventory" : "store";
  const switchTab = (value: string) => { const next = new URLSearchParams(params); if (value === "store") next.delete("tab"); else next.set("tab", value); setParams(next, { replace: true }); };
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const { catalog, inventory, catalogLoading, inventoryLoading, catalogError, inventoryError, retryCatalog, retryInventory, purchaseEquipment, maintainEquipment, isPurchasing, isMaintaining } =
    useEquipmentStore(profileId ?? undefined);

  const filteredCatalog = catalog.filter((item) =>
    categoryFilter === "all" || item.category === categoryFilter
  );

  return (
    <FMPageScaffold
      title="Equipment Store"
      subtitle="Browse professional music equipment"
      icon={ShoppingCart}
      backTo="/hub/career-business"
    >

      <Tabs value={tab} onValueChange={switchTab} className="space-y-3">
        <SummaryTabsList label="Equipment store sections">
          <SummaryTab tab="store" title="Shop equipment" icon={ShoppingCart} description="Instruments, amplifiers and effects" />
          <SummaryTab tab="inventory" title="Owned equipment" icon={Package} value={!profileId || inventoryError ? "Unavailable" : inventoryLoading ? "Loading…" : inventory.length} description="Condition and maintenance" />
        </SummaryTabsList>
        <Button asChild size="sm" variant="outline"><Link to="/inventory">Personal inventory</Link></Button>

        <TabsContent value="store" className="space-y-4">
          <Card>
            <CardContent className="pt-6">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="min-h-11 w-full sm:w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="instrument">Instruments</SelectItem>
                  <SelectItem value="amplifier">Amplifiers</SelectItem>
                  <SelectItem value="effects">Effects</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {catalogLoading ? (
            <Card>
              <CardContent className="p-6">Loading...</CardContent>
            </Card>
          ) : catalogError ? (<div role="alert">Equipment catalogue unavailable. <Button variant="outline" onClick={() => void retryCatalog()}>Retry</Button></div>) : filteredCatalog.length === 0 ? (<p className="py-6 text-center text-muted-foreground">No equipment matches this category.</p>) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredCatalog.map((item) => {
                const owned = inventory.some(entry => entry.equipment_id === item.id);
                const stock = (item as typeof item & { stock_quantity?: number | null }).stock_quantity;
                const soldOut = stock != null && stock <= 0;
                return (
                <Card key={item.id} className="overflow-hidden">
                  <div className="h-36 bg-muted/30"><img loading="lazy" src={getGearImage(item.category, item.subcategory)} alt={item.name} className="h-full w-full object-contain" /></div>
                  <CardHeader>
                    <CardTitle className="text-base break-words">{item.name}</CardTitle>
                    <CardDescription>{item.brand}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground line-clamp-2">{item.description}</p>
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <span className="text-lg font-bold">${item.base_price.toLocaleString()}</span>
                      <Button size="sm" className="min-h-10" onClick={() => purchaseEquipment(item.id)} disabled={isPurchasing || !profileId || inventoryLoading || inventoryError || owned || soldOut}>
                        <ShoppingCart className="h-4 w-4 mr-1" />
                        {soldOut ? "Sold out" : inventoryLoading || inventoryError ? "Ownership unavailable" : owned ? "Owned" : "Buy"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ); })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="inventory">
          {inventoryLoading ? <p role="status">Loading equipment…</p> : inventoryError ? <div role="alert">Owned equipment unavailable. <Button variant="outline" onClick={() => void retryInventory()}>Retry</Button></div> : inventory.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center">
                <Package className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                <p className="text-muted-foreground">No equipment yet</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {inventory.map((item) => (
                <Card key={item.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{item.equipment?.name ?? "Equipment details unavailable"}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div>
                      <div className="flex justify-between text-sm mb-1">
                        <span>Condition</span>
                        <span>{item.condition == null ? "Unknown" : `${item.condition}%`}</span>
                      </div>
                      {item.condition != null && <Progress value={item.condition} aria-label="Equipment condition" />}
                    </div>
                    {item.equipment && item.condition != null && item.condition < 100 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => maintainEquipment(item.id)}
                        disabled={isMaintaining || !profileId}
                      >
                        <Wrench className="h-4 w-4 mr-1" />
                        Maintain · ${Math.floor(item.equipment.base_price * 0.1).toLocaleString()}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default EnhancedEquipmentStore;
