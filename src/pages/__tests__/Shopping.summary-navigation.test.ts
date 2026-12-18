import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const shop = readFileSync("src/pages/Shop.tsx", "utf8");
const premium = readFileSync("src/pages/hubs/PremiumStoreHub.tsx", "utf8");
const skin = readFileSync("src/pages/SkinStore.tsx", "utf8");
const hooks = readFileSync("src/hooks/useSkinStore.ts", "utf8");
const rewards = readFileSync("src/pages/BlindBoxInventory.tsx", "utf8");

describe("Shopping summary navigation", () => {
  it("consolidates store entry points without changing checkout destinations", () => {
    expect(premium).toContain('pathname: "/shop", search, hash');
    for (const path of ["/gear-shop", "/clothing-shop", "/skin-store", "/skin-store?tab=owned", "/inventory", "/blind-boxes/inventory", "/vip-subscribe", "/buy-character-slot"]) {
      expect(shop).toContain(`to="${path}"`);
    }
    expect(shop).toContain('CHECKOUT_PRICING');
    expect(shop).toContain('create-donation');
  });
  it("keeps skin sections and collection deep links reachable", () => {
    for (const tab of ["market","featured","new","collections","browse","instruments","owned"]) {
      expect(skin).toContain(`<SummaryTab tab="${tab}"`);
      expect(skin).toContain(`<TabsContent value="${tab}"`);
    }
    expect(skin).toContain('params.get("collection")');
    expect(skin).toContain('next.set("collection", collectionId)');
    expect(skin).toContain('aria-label="Search clothing designs"');
  });
  it("defers catalogues and requires verified ownership before skin purchases", () => {
    expect(skin).toContain('useFeaturedItems(activeTab === "featured")');
    expect(skin).toContain('useNewArrivals(activeTab === "new")');
    expect(skin).toContain('useClothingItems(undefined, activeTab === "owned")');
    expect(skin).toContain('useStoreClothingItems(selectedCollection || undefined, activeTab === "collection" && !!selectedCollection)');
    expect(skin).toContain('if (!ownershipReady) return;');
    expect(skin).toContain('ownedQuery.isSuccess && !ownedQuery.isError');
    expect(skin).toContain('unresolvedOwned.length');
    expect(hooks).toContain('enabled = true');
    expect(hooks).toContain('purchase_clothing_item_atomic');
  });
  it("labels bounded reward history and distinguishes unavailable data", () => {
    expect(rewards).toContain('.limit(1000)');
    expect(rewards).toContain('up to 1,000 recent openings');
    expect(rewards).toContain('Reward history unavailable.');
    expect(rewards).toContain('Retry reward details');
    for (const tab of ["all","instruments","songs"]) expect(rewards).toContain(`<SummaryTab tab="${tab}"`);
  });
});
