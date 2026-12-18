import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const inventory = readFileSync("src/pages/InventoryManager.tsx", "utf8");
const store = readFileSync("src/pages/EnhancedEquipmentStore.tsx", "utf8");
const stage = readFileSync("src/pages/StageEquipmentSystem.tsx", "utf8");

describe("Inventory and equipment summary navigation", () => {
  it("retains all inventory categories and explicit count states", () => {
    for (const tab of ["instruments", "books", "underworld", "festival", "keys"]) {
      expect(inventory).toContain(`<SummaryTab tab="${tab}"`);
      expect(inventory).toContain(`<TabsContent value="${tab}"`);
    }
    expect(inventory).toContain('!profileId || error ? "Unavailable" : loading ? "Loading…" : total');
    expect(inventory).toContain('to="/gear-shop?tab=inventory"');
    expect(inventory).toContain('to="/stage-equipment"');
    expect(inventory).toContain('to="/avatar-designer"');
  });
  it("preserves direct access to equipment maintenance", () => {
    expect(store).toContain('params.get("tab") === "inventory"');
    expect(store).toContain('<SummaryTab tab="inventory"');
    expect(store).toContain("maintainEquipment(item.id)");
    expect(store).toContain("purchaseEquipment(item.id)");
  });
  it("defers the stage catalogue to recommendation and shopping views", () => {
    expect(stage).toContain('enabled: Boolean(bandId) && (tab === "recommended" || tab === "market")');
    for (const tab of ["live", "inventory", "recommended", "market"]) {
      expect(stage).toContain(`<SummaryTab tab="${tab}"`);
      expect(stage).toContain(`<TabsContent value="${tab}"`);
    }
    expect(stage).toContain("resolveBandEquipmentLiveSetup");
    expect(stage).toContain("equipmentError");
    expect(stage).toContain("Number.isFinite(item.condition_rating)");
    expect(stage).toContain('averageCondition ?? "—"');
  });
  it("retains the existing item and band-equipment actions", () => {
    expect(inventory).toContain("sellGear.mutate(g.id)");
    expect(inventory).toContain("useItem.mutate(currentItem.id");
    expect(stage).toContain("updateLiveSetupMutation");
    expect(stage).toContain("purchaseMutation.mutate");
    expect(stage).toContain("<EquipmentRepairButton");
  });
});
