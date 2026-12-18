import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  ShoppingBag,
  Clock,
  Star,
  Crown,
  ArrowLeft,
  Shirt,
  Guitar,
} from "lucide-react";
import { CollectionCard } from "@/components/skin-store/CollectionCard";
import { StoreItemCard } from "@/components/skin-store/StoreItemCard";
import { FeaturedCarousel } from "@/components/skin-store/FeaturedCarousel";
import { ItemPreviewDialog, type ClothingPurchaseCustomization } from "@/components/skin-store/ItemPreviewDialog";
import { InstrumentSkinCard } from "@/components/skin-store/InstrumentSkinCard";
import { InstrumentSkinPreviewDialog, type InstrumentSkinPurchaseCustomization } from "@/components/skin-store/InstrumentSkinPreviewDialog";
import type { InstrumentSkinItem } from "@/features/instrument-skins/instrumentSkin";
import {
  useSkinCollections,
  useClothingItems,
  useStoreClothingItems,
  useFeaturedItems,
  useNewArrivals,
  useOwnedSkins,
  usePurchaseSkin,
  useInstrumentSkinItems,
  usePurchaseInstrumentSkin,
  ClothingItem,
} from "@/hooks/useSkinStore";
import { useVipStatus } from "@/hooks/useVipStatus";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { useBuySkinCollectionSet, useConfirmSkinSetReturn, SKIN_SET_PRICE_LABEL } from "@/hooks/useSkinCollectionSet";
import { SkinMarketTab } from "@/components/skin-store/SkinMarketTab";
import { Store } from "lucide-react";
import { Input } from "@/components/ui/input";

const SkinStore = () => {
  const { profileId } = useActiveProfile();
  return <SkinStoreContent key={profileId ?? "no-profile"} profileId={profileId} />;
};

const SkinStoreContent = ({ profileId }: { profileId: string | null | undefined }) => {
  const [params, setParams] = useSearchParams();
  const selectedCollection = params.get("collection");
  const requestedTab = params.get("tab");
  const activeTab = requestedTab === "collection" && selectedCollection ? "collection" : requestedTab && ["market","featured","new","collections","browse","instruments","owned"].includes(requestedTab) ? requestedTab : "featured";
  const setActiveTab = (value: string) => { const next = new URLSearchParams(params); next.set("tab", value); if (value !== "collection") next.delete("collection"); setParams(next, { replace: true }); };
  const [packSearch, setPackSearch] = useState('');
  const [itemSearch, setItemSearch] = useState("");
  const [previewItem, setPreviewItem] = useState<ClothingItem | null>(null);
  const [previewInstrument, setPreviewInstrument] = useState<InstrumentSkinItem | null>(null);
  const collectionsQuery = useSkinCollections();
  const featuredQuery = useFeaturedItems(activeTab === "featured");
  const newQuery = useNewArrivals(activeTab === "new");
  const collectionQuery = useStoreClothingItems(selectedCollection || undefined, activeTab === "collection" && !!selectedCollection);
  const allQuery = useStoreClothingItems(undefined, ["featured","collections","browse"].includes(activeTab));
  const ownedCatalogQuery = useClothingItems(undefined, activeTab === "owned");
  const ownedQuery = useOwnedSkins(profileId ?? null);
  const instrumentQuery = useInstrumentSkinItems(activeTab === "instruments" || activeTab === "owned");
  const { data: collections = [], isLoading: collectionsLoading } = collectionsQuery;
  const { data: featuredItems = [] } = featuredQuery;
  const { data: newArrivals = [] } = newQuery;
  const { data: collectionItems = [] } = collectionQuery;
  const { data: allItems = [] } = allQuery;
  const { data: ownedCatalogItems = [] } = ownedCatalogQuery;
  const { data: ownedSkins = [] } = ownedQuery;
  const { data: instrumentItems = [] } = instrumentQuery;
  const ownershipReady = !!profileId && ownedQuery.isSuccess && !ownedQuery.isError;
  const detailQueries = activeTab === "featured" ? [featuredQuery, collectionsQuery, allQuery] : activeTab === "new" ? [newQuery] : activeTab === "collections" ? [collectionsQuery, allQuery] : activeTab === "collection" ? [collectionsQuery, collectionQuery] : activeTab === "browse" ? [allQuery] : activeTab === "instruments" ? [instrumentQuery] : activeTab === "owned" ? [ownedCatalogQuery, instrumentQuery] : [];
  const blockingQueries = activeTab === "market" ? [] : [...detailQueries, ownedQuery];
  const hasError = blockingQueries.some(query => query.isError);
  const isLoading = blockingQueries.some(query => query.isLoading);
  const contentReady = activeTab === "market" || (ownershipReady && !hasError && !isLoading);
  const { data: vipStatus } = useVipStatus();
  const purchaseMutation = usePurchaseSkin();
  const instrumentPurchaseMutation = usePurchaseInstrumentSkin();
  const buySet = useBuySkinCollectionSet();
  useConfirmSkinSetReturn();

  const ownedItemIds = ownedSkins.filter((skin) => skin.item_type === 'clothing').map((skin) => skin.item_id);
  const ownedInstrumentIds = ownedSkins.filter((skin) => skin.item_type === 'instrument').map((skin) => skin.item_id);
  const ownedClothingItems = ownedCatalogItems.filter((item) => ownedItemIds.includes(item.id));
  const ownedInstrumentItems = instrumentItems.filter((item) => ownedInstrumentIds.includes(item.id));
  const unresolvedOwned = ownedSkins.filter(skin => skin.item_type === "clothing" ? !ownedClothingItems.some(item => item.id === skin.item_id) : skin.item_type === "instrument" ? !ownedInstrumentItems.some(item => item.id === skin.item_id) : true);
  const previewOwnedSkin = previewItem
    ? ownedSkins.find((skin) => skin.item_type === 'clothing' && skin.item_id === previewItem.id) || null
    : null;
  const previewOwnedInstrument = previewInstrument
    ? ownedSkins.find((skin) => skin.item_type === 'instrument' && skin.item_id === previewInstrument.id) || null
    : null;

  const handlePurchase = (item: ClothingItem, customization?: ClothingPurchaseCustomization) => {
    if (!ownershipReady) return;
    if (item.collection_id) {
      buySet.mutate(item.collection_id);
      return;
    }
    purchaseMutation.mutate({
      itemId: item.id,
      variantKey: customization?.variantKey || null,
      zoneColours: customization?.zoneColours || {},
    }, {
      onSuccess: () => {
        setPreviewItem((current) => current?.id === item.id ? null : current);
      },
    });
  };

  const handlePreview = (item: ClothingItem) => {
    setPreviewItem(item);
  };

  const handleInstrumentPurchase = (item: InstrumentSkinItem, customization: InstrumentSkinPurchaseCustomization) => {
    if (!ownershipReady) return;
    if (item.collection_id) {
      buySet.mutate(item.collection_id);
      return;
    }
    instrumentPurchaseMutation.mutate({
      itemId: item.id,
      variantKey: customization.variantKey,
      zoneColours: customization.zoneColours,
    }, {
      onSuccess: () => setPreviewInstrument((current) => current?.id === item.id ? null : current),
    });
  };

  const handleViewCollection = (collectionId: string) => {
    const next = new URLSearchParams(params); next.set("collection", collectionId); next.set("tab", "collection"); setParams(next);
  };

  const handleBackToCollections = () => {
    setActiveTab("collections");
  };

  const collectionItemCounts = collections.reduce((acc, col) => {
    acc[col.id] = allItems.filter((item) => item.collection_id === col.id).length;
    return acc;
  }, {} as Record<string, number>);

  const browseGroups = [
    { key: "tops", label: "Tops & Jackets", slots: ["top", "outerwear"] },
    { key: "bottoms", label: "Bottoms", slots: ["bottom"] },
    { key: "footwear", label: "Footwear", slots: ["footwear"] },
    { key: "accessories", label: "Accessories", slots: ["accessory", "headwear", "eyewear"] },
  ] as const;
  const getItemsBySlots = (slots: readonly string[]) =>
    allItems.filter((item) => slots.includes(String(item.wearable_slot || "")) && `${item.name} ${item.category} ${item.description ?? ""}`.toLowerCase().includes(itemSearch.trim().toLowerCase()));

  const selectedCollectionData = collections.find((c) => c.id === selectedCollection);

  return (
    <FMPageScaffold
      title="Skin Store"
      subtitle="Customize your avatar and stage instruments with exclusive skins, colours and designs"
      icon={ShoppingBag}
      backTo="/shop"
      headerActions={
        vipStatus?.isVip ? (
          <Badge className="bg-warning/20 text-warning border-warning/30">
            <Crown className="h-3.5 w-3.5 mr-1" />
            VIP Member
          </Badge>
        ) : undefined
      }
    >
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <SummaryTabsList label="Skin store sections" className="grid-cols-2 lg:grid-cols-4">
          <SummaryTab tab="market" title="Market" icon={Store} description="Player listings" />
          <SummaryTab tab="featured" title="Featured" icon={Star} description="Selected designs" />
          <SummaryTab tab="new" title="New arrivals" icon={Sparkles} description="Last 30 days" />
          <SummaryTab tab="collections" title="Skin packs" icon={ShoppingBag} description="Browse genre collections" />
          <SummaryTab tab="browse" title="Clothing" icon={Shirt} description="Find individual cosmetics" />
          <SummaryTab tab="instruments" title="Instrument skins" icon={Guitar} description="Guitar and bass designs" />
          <SummaryTab tab="owned" title="My skins" icon={Clock} value={ownershipReady ? ownedSkins.length : ownedQuery.isLoading ? "Loading…" : "Unavailable"} description="Owned cosmetic records" />
        </SummaryTabsList>
        {!contentReady && <Card role={hasError ? "alert" : "status"}><CardContent className="space-y-2 p-4">
          <p>{!profileId ? "Select a character to view skin ownership." : hasError ? "Skin catalogue or ownership unavailable." : "Loading skins…"}</p>
          {hasError && <Button variant="outline" size="sm" onClick={() => { for (const query of blockingQueries) if (query.isError) void query.refetch(); }}>Retry</Button>}
        </CardContent></Card>}
        {contentReady && <>


        <TabsContent value="featured" className="space-y-6">
          {featuredItems.length > 0 ? (
            <>
              <Card className="bg-gradient-primary border-none">
                <CardContent className="p-6">
                  <h2 className="text-xl font-bold text-primary-foreground mb-4">
                    ✨ Featured This Week
                  </h2>
                  <FeaturedCarousel
                    items={featuredItems}
                    ownedItemIds={ownedItemIds}
                    onPurchase={handlePurchase}
                    onPreview={handlePreview}
                  />
                </CardContent>
              </Card>

              {collections.filter((c) => c.ends_at).length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                    <Clock className="h-5 w-5 text-warning" />
                    Limited Time Offers
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {collections
                      .filter((c) => c.ends_at)
                      .slice(0, 3)
                      .map((collection) => (
                        <CollectionCard
                          key={collection.id}
                          collection={collection}
                          itemCount={collectionItemCounts[collection.id]}
                          onViewCollection={handleViewCollection}
                        />
                      ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <Card>
              <CardContent className="p-12 text-center">
                <Sparkles className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No featured items right now. Check back soon!</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="new" className="space-y-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            New Arrivals (Last 30 Days)
          </h2>
          {newArrivals.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
              {newArrivals.map((item) => (
                <StoreItemCard
                  key={item.id}
                  item={item}
                  isOwned={ownedItemIds.includes(item.id)}
                  onPurchase={handlePurchase}
                  onPreview={handlePreview}
                />
              ))}
            </div>
          ) : (
            <Card><CardContent className="p-12 text-center"><p className="text-muted-foreground">No new arrivals yet.</p></CardContent></Card>
          )}
        </TabsContent>

        <TabsContent value="collections" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Genre skin packs</h2><Input aria-label="Search skin packs" placeholder="Search genre or pack" className="w-full sm:w-64" value={packSearch} onChange={event => setPackSearch(event.target.value)} /></div>
          {collectionsLoading ? (
            <div className="text-center py-12">Loading collections...</div>
          ) : collections.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {collections.filter(collection => `${collection.name} ${collection.theme ?? ''} ${collection.description ?? ''}`.toLowerCase().includes(packSearch.trim().toLowerCase())).map((collection) => (
                <CollectionCard
                  key={collection.id}
                  collection={collection}
                  itemCount={collectionItemCounts[collection.id]}
                  onViewCollection={handleViewCollection}
                />
              ))}
            </div>
          ) : (
            <Card><CardContent className="p-12 text-center"><p className="text-muted-foreground">No collections available.</p></CardContent></Card>
          )}
          {!collectionsLoading && collections.length > 0 && !collections.some(collection => `${collection.name} ${collection.theme ?? ''} ${collection.description ?? ''}`.toLowerCase().includes(packSearch.trim().toLowerCase())) && <p className="text-sm text-muted-foreground">No matching packs.</p>}
        </TabsContent>

        <TabsContent value="collection" className="space-y-6">
          {!selectedCollectionData && <div className="space-y-2"><p>Collection unavailable.</p><Button variant="outline" onClick={handleBackToCollections}>Back to Collections</Button></div>}
          {selectedCollectionData && (
            <>
              <Button variant="ghost" onClick={handleBackToCollections} className="mb-4">
                <ArrowLeft className="h-4 w-4 mr-2" />Back to Collections
              </Button>

              <Card className="bg-gradient-primary border-none mb-6">
                <CardContent className="p-6">
                  <h2 className="text-xl font-bold text-primary-foreground">{selectedCollectionData.name}</h2>
                  {selectedCollectionData.description && (
                    <p className="text-primary-foreground/80 mt-2">{selectedCollectionData.description}</p>
                  )}
                  <div className="mt-4 flex items-center gap-3 flex-wrap">
                    {collectionItems.length > 0 && collectionItems.every((item) => ownedItemIds.includes(item.id)) ? (
                      <Badge variant="secondary">Set owned</Badge>
                    ) : (
                      <Button variant="secondary" disabled={buySet.isPending} onClick={() => buySet.mutate(selectedCollectionData.id)}>
                        {buySet.isPending ? "Opening checkout..." : `Buy full set — ${SKIN_SET_PRICE_LABEL}`}
                      </Button>
                    )}
                    <span className="text-xs text-primary-foreground/80">Real-money purchase. Unlocks every item in this collection for your current character.</span>
                  </div>
                </CardContent>
              </Card>

              {collectionItems.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  {collectionItems.map((item) => (
                    <StoreItemCard
                      key={item.id}
                      item={item}
                      isOwned={ownedItemIds.includes(item.id)}
                      onPurchase={handlePurchase}
                      onPreview={handlePreview}
                    />
                  ))}
                </div>
              ) : (
                <Card><CardContent className="p-12 text-center"><p className="text-muted-foreground">No items in this collection yet.</p></CardContent></Card>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="browse" className="space-y-6">
          <Input aria-label="Search clothing designs" placeholder="Search clothing designs" value={itemSearch} onChange={event => setItemSearch(event.target.value)} />
          <div className="space-y-4">
            {browseGroups.map((group) => {
              const categoryItems = getItemsBySlots(group.slots);
              if (categoryItems.length === 0) return null;

              return (
                <div key={group.key} className="mb-8">
                  <h3 className="text-lg font-semibold mb-4">{group.label}</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                    {categoryItems.map((item) => (
                      <StoreItemCard
                        key={item.id}
                        item={item}
                        isOwned={ownedItemIds.includes(item.id)}
                        onPurchase={handlePurchase}
                        onPreview={handlePreview}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          {!browseGroups.some(group => getItemsBySlots(group.slots).length > 0) && <p className="text-sm text-muted-foreground">No matching clothing designs.</p>}
        </TabsContent>

        <TabsContent value="instruments" className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2"><Guitar className="h-5 w-5 text-primary" />Instrument Skin Designer</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose a guitar or bass design, change unlocked finish zones, then save it as the instrument you take on stage.</p>
          </div>
          {instrumentItems.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {instrumentItems.map((item) => (
                <InstrumentSkinCard key={item.id} item={item} isOwned={ownedInstrumentIds.includes(item.id)} onPreview={setPreviewInstrument} />
              ))}
            </div>
          ) : (
            <Card><CardContent className="p-12 text-center"><Guitar className="h-12 w-12 text-muted-foreground mx-auto mb-4" /><p className="text-muted-foreground">No instrument skins are available yet.</p></CardContent></Card>
          )}
        </TabsContent>

        <TabsContent value="owned" className="space-y-6">
          <Button asChild variant="outline" size="sm"><Link to="/avatar-designer">Manage appearance</Link></Button>
          {unresolvedOwned.length > 0 && <p role="status" className="text-sm text-muted-foreground">{unresolvedOwned.length} owned records could not be matched to current catalogue details.</p>}
          {ownedClothingItems.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
              {ownedClothingItems.map((item) => (
                <StoreItemCard
                  key={item.id}
                  item={item}
                  isOwned={true}
                  onPurchase={handlePurchase}
                  onPreview={handlePreview}
                />
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-8 text-center">
                <ShoppingBag className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">{ownedItemIds.length > 0 ? "Owned clothing details unavailable." : "You don’t own any clothing yet."}</p>
              </CardContent>
            </Card>
          )}
          {ownedInstrumentItems.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold flex items-center gap-2"><Guitar className="h-5 w-5" />Your instrument skins</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {ownedInstrumentItems.map((item) => <InstrumentSkinCard key={item.id} item={item} isOwned onPreview={setPreviewInstrument} />)}
              </div>
            </div>
          )}
          {ownedSkins.length === 0 && <Button variant="default" onClick={() => setActiveTab("featured")}>Browse Store</Button>}
        </TabsContent>

        <TabsContent value="market" className="space-y-6">
          <SkinMarketTab />
        </TabsContent>
        </>}
      </Tabs>

      {contentReady && <InstrumentSkinPreviewDialog
        item={previewInstrument}
        ownedSkin={previewOwnedInstrument}
        onClose={() => setPreviewInstrument(null)}
        onPurchase={handleInstrumentPurchase}
      />}

      {contentReady && <ItemPreviewDialog
        item={previewItem}
        isOwned={!!previewOwnedSkin}
        ownedSkin={previewOwnedSkin}
        onClose={() => setPreviewItem(null)}
        onPurchase={handlePurchase}
      />}
    </FMPageScaffold>
  );
};

export default SkinStore;
