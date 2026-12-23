import { StagecraftInstrumentCollection } from "@/features/stagecraft/StagecraftInstrumentCollection";
import { GearArtwork } from "@/components/character/GearArtwork";
import { LifeNavigation } from "@/components/character/LifeNavigation";
import { uiV2Class } from "@/config/uiV2";
import { ArtworkFrame } from "@/components/game-art/GameArtwork";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useGameData } from "@/hooks/useGameData";
import { useEquipmentStore, type PlayerEquipment } from "@/hooks/useEquipmentStore";
import { useEquipPlayerEquipment } from "@/hooks/usePlayerEquipmentMutations";
import { GearMarketplaceBrowser } from "@/components/gear/marketplace/GearMarketplaceBrowser";
import { GearMarketplaceListings } from "@/components/gear/marketplace/GearMarketplaceListings";
import { GearMarketplacePurchases } from "@/components/gear/marketplace/GearMarketplacePurchases";
import { FMFilterBar } from "@/components/fm/FMFilterBar";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import {
  Activity,
  Brain,
  CheckCircle2,
  Guitar,
  Heart,
  Info,
  Package,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Wrench,
  XCircle,
  Zap,
  LayoutGrid,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getGearImage } from "@/utils/gearImages";
import {
  getPersonalGearFitLabel,
  getPersonalGearRoleBonusPercent,
  personalGearMatchesRole,
  type PersonalGearItemLike,
} from "@/utils/personalGear";
import { supabase } from "@/integrations/supabase/client";

const rarityColors: Record<string, string> = {
  common: "bg-slate-500",
  uncommon: "bg-emerald-500",
  rare: "bg-blue-500",
  epic: "bg-purple-500",
  legendary: "bg-amber-500",
};

const statIcons: Record<string, any> = {
  performance: Activity,
  creativity: Sparkles,
  energy: Zap,
  health: Heart,
  focus: Brain,
  charisma: Star,
};

const asPersonalGear = (item: any): PersonalGearItemLike => ({
  category: item?.category,
  subcategory: item?.subcategory,
  rarity: item?.rarity,
  stat_boosts:
    item?.stat_boosts && typeof item.stat_boosts === "object"
      ? item.stat_boosts
      : null,
});

function RoleFit({ item, role, compact = false }: { item: any; role?: string | null; compact?: boolean }) {
  const gear = asPersonalGear(item);
  const fits = personalGearMatchesRole(gear.category, gear.subcategory, role);
  const bonus = getPersonalGearRoleBonusPercent(gear, role);

  if (!role) {
    return (
      <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
        <Info className="mr-1 inline h-3.5 w-3.5" /> Set a band role to see whether this gear improves your live performance.
      </div>
    );
  }

  return (
    <div className={cn("rounded-md border p-2", fits ? "border-primary/30 bg-primary/5" : "bg-muted/20")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant={fits ? "default" : "secondary"} className="gap-1">
          {fits ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
          {getPersonalGearFitLabel(gear, role)}
        </Badge>
        {fits && bonus > 0 && <span className="text-xs font-semibold text-primary">+{bonus}% role bonus</span>}
      </div>
      {!compact && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          {fits
            ? "When equipped, this contributes to your musician role performance. Combined equipped personal-gear bonus is capped at +50%."
            : "You can still own or equip it, but it does not contribute to your current musician-role score."}
        </p>
      )}
    </div>
  );
}

function LuthieryBuildDetails({ item }: { item: PlayerEquipment }) {
  const detail = item.luthiery;
  if (!detail) return null;
  const materialNames = detail.material_snapshot
    .map((entry) => String(entry.materialName ?? ""))
    .filter(Boolean);

  return (
    <div className="space-y-2 rounded-md border border-primary/20 bg-primary/5 p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">Verified player-crafted instrument</span>
        <Badge variant="secondary">Quality {detail.final_quality}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-muted-foreground">
        <span>Maker</span><span className="text-right font-medium text-foreground">{detail.maker_name}</span>
        <span>Shape</span><span className="text-right font-medium text-foreground">{detail.shape_name}</span>
        <span>Finish</span><span className="text-right font-medium text-foreground">{detail.finish_name}</span>
        <span>Colour</span>
        <span className="flex items-center justify-end gap-1.5 font-medium text-foreground">
          <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: detail.colour }} />
          {detail.colour}
        </span>
      </div>
      {materialNames.length > 0 && (
        <div>
          <div className="text-muted-foreground">Materials</div>
          <div className="mt-1 text-foreground">{materialNames.join(" · ")}</div>
        </div>
      )}
    </div>
  );
}


export default function Gear() {
  const [sectionTab, setSectionTab] = useSectionTab("shop", ["shop", "marketplace", "inventory", "equipped", "maintenance"]);
  const { profile } = useGameData();
  const profileId = profile?.id;

  const {
    catalog,
    inventory,
    catalogLoading, inventoryLoading, catalogError, inventoryError, retryCatalog, retryInventory,
    purchaseEquipment,
    maintainEquipment,
    isPurchasing,
    isMaintaining,
  } = useEquipmentStore(profileId);
  const { equipGear, isUpdating } = useEquipPlayerEquipment();

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [rarityFilter, setRarityFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");

  const { data: bandRole, isLoading: roleLoading, isError: roleError } = useQuery({
    queryKey: ["personal-gear-band-role", profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("band_members")
        .select("instrument_role,band_id")
        .eq("profile_id", profileId)
        .eq("is_touring_member", false)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data?.instrument_role as string | null) || null;
    },
  });

  const categories = useMemo(() => {
    const values = new Set(catalog.map((item) => item.category));
    return ["all", ...Array.from(values)];
  }, [catalog]);

  const brands = useMemo(() => {
    const values = new Set(catalog.map((item) => item.brand).filter(Boolean));
    return ["all", ...Array.from(values).sort()];
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const filtered = catalog.filter((item) => {
      const search = searchQuery.toLowerCase();
      const matchesSearch =
        item.name.toLowerCase().includes(search) ||
        item.description?.toLowerCase().includes(search) ||
        item.brand?.toLowerCase().includes(search);
      return (
        matchesSearch &&
        (categoryFilter === "all" || item.category === categoryFilter) &&
        (rarityFilter === "all" || item.rarity?.toLowerCase() === rarityFilter) &&
        (brandFilter === "all" || item.brand === brandFilter)
      );
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "price-low": return a.base_price - b.base_price;
        case "price-high": return b.base_price - a.base_price;
        case "quality": return (b.quality_rating || 0) - (a.quality_rating || 0);
        case "role-fit": {
          const aFit = personalGearMatchesRole(a.category, a.subcategory, bandRole) ? 1 : 0;
          const bFit = personalGearMatchesRole(b.category, b.subcategory, bandRole) ? 1 : 0;
          return bFit - aFit || a.name.localeCompare(b.name);
        }
        default: return a.name.localeCompare(b.name);
      }
    });

    return filtered;
  }, [catalog, searchQuery, categoryFilter, rarityFilter, brandFilter, sortBy, bandRole]);

  const equippedItems = useMemo(() => inventory.filter((item) => item.is_equipped), [inventory]);
  const unknownConditionCount = inventory.filter(item => item.condition == null).length;
  const inventoryUnavailable = inventoryLoading || inventoryError || !profileId;
  const roleBonusUnavailable = inventoryUnavailable || roleLoading || roleError;
  const needsMaintenance = useMemo(() => inventory.filter((item) => item.condition != null && item.condition < 70), [inventory]);

  const roleActiveEquipped = useMemo(
    () => equippedItems.filter((item) => personalGearMatchesRole(item.equipment.category, (item.equipment as any).subcategory, bandRole)),
    [equippedItems, bandRole],
  );

  const equippedRoleBonus = useMemo(
    () => Math.min(
      50,
      roleActiveEquipped.reduce(
        (total, item) => total + getPersonalGearRoleBonusPercent(asPersonalGear(item.equipment), bandRole),
        0,
      ),
    ),
    [roleActiveEquipped, bandRole],
  );

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);

  const renderStatBoosts = (statBoosts: any) => {
    if (!statBoosts || typeof statBoosts !== "object") return null;
    return (
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(statBoosts).map(([stat, value]) => {
          const Icon = statIcons[stat.toLowerCase()] || TrendingUp;
          return (
            <div key={stat} className="flex items-center gap-2 text-sm">
              <Icon className="h-4 w-4 text-muted-foreground" />
              <span className="capitalize text-muted-foreground">{stat}</span>
              <span className="font-semibold">+{String(value)}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const handleEquip = (item: PlayerEquipment, equip: boolean) => {
    equipGear({
      playerEquipmentId: item.id,
      equip,
      inventorySource: item.inventory_source ?? "catalog",
      activityMessage: equip ? "Equipped personal gear" : "Unequipped personal gear",
    });
  };

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Personal Gear"
      subtitle="Your instruments and personal rig improve your musician role. Band Equipment and Show Crew are handled separately in Live Setup."
      icon={Guitar}
      backTo="/hub/career-business"
      headerActions={
        <div className="text-right">
          <div className="text-[10px] text-muted-foreground tracking-wide">Balance</div>
          <div className="text-base font-bold tabular-nums">{profile?.cash == null ? "Unavailable" : formatCurrency(profile.cash)}</div>
        </div>
      }
    >
      {uiV2Class && <LifeNavigation current="Gear" />}
      <Card className="mb-4 border-primary/30 bg-primary/5">
        <CardContent className="grid gap-3 p-4 md:grid-cols-[1.2fr_1fr_1fr] md:items-center">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Current band role</div>
            <div className="text-xl font-bold">{roleLoading || roleError ? "Unavailable" : bandRole || "No role set"}</div>
            <p className="mt-1 text-xs text-muted-foreground">Only compatible equipped gear contributes to your live musician-role calculation.</p>
          </div>
          <div className="rounded-md border bg-background/70 p-3">
            <div className="text-xs text-muted-foreground">Role-active equipped gear</div>
            <div className="text-2xl font-bold">{roleBonusUnavailable ? "—" : roleActiveEquipped.length}</div>
            <div className="text-xs text-muted-foreground">{inventoryUnavailable ? "Inventory unavailable" : `of ${equippedItems.length} equipped item${equippedItems.length === 1 ? "" : "s"}`}</div>
          </div>
          <div className="rounded-md border bg-background/70 p-3">
            <div className="text-xs text-muted-foreground">Estimated personal gear bonus</div>
            <div className="text-2xl font-bold">{roleBonusUnavailable ? "—" : `+${equippedRoleBonus}%`}</div>
            <div className="text-xs text-muted-foreground">Applied to your role skill · capped at +50%</div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={sectionTab} onValueChange={setSectionTab} className="space-y-4">
        <SummaryTabsList label="Gear sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <SummaryTab tab="shop" title="Shop" icon={ShoppingCart} description="New equipment" />
          <SummaryTab tab="marketplace" title="Marketplace" icon={Store} description="Used gear from players" />
          <SummaryTab tab="inventory" title="My gear" icon={Package} value={inventoryUnavailable ? "—" : inventory.length} description="Everything you own" />
          <SummaryTab tab="equipped" title="Equipped" icon={Guitar} value={inventoryUnavailable ? "—" : equippedItems.length} description="In use on stage" />
          <SummaryTab tab="maintenance" title="Maintenance" icon={Wrench} value={inventoryUnavailable ? "—" : needsMaintenance.length} description="Needs attention" />
        </SummaryTabsList>

        <TabsContent value="shop" className="space-y-4">
          <Card>
            <CardContent className="flex gap-3 p-3 text-sm text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p><strong className="text-foreground">Personal Gear is not Band Equipment.</strong> Buy instruments, microphones, amps and personal rig items here. Use the role-fit badge to see whether an item will contribute to your current live-performance role.</p>
            </CardContent>
          </Card>

          <FMFilterBar
            label={`Catalog (${filteredCatalog.length})`}
            search={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search gear or brand…"
            pills={["all", "common", "uncommon", "rare", "epic", "legendary"].map((value) => ({ value, label: value === "all" ? "All" : value.charAt(0).toUpperCase() + value.slice(1) }))}
            activePill={rarityFilter}
            onPillChange={setRarityFilter}
            right={
              <>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="h-7 w-36 text-xs"><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>{categories.map((value) => <SelectItem key={value} value={value} className="capitalize">{value === "all" ? "All categories" : value}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={brandFilter} onValueChange={setBrandFilter}>
                  <SelectTrigger className="h-7 w-36 text-xs"><SelectValue placeholder="Brand" /></SelectTrigger>
                  <SelectContent>{brands.map((value) => <SelectItem key={value} value={value}>{value === "all" ? "All brands" : value}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="h-7 w-40 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="role-fit">Best for my role</SelectItem>
                    <SelectItem value="name">Name</SelectItem>
                    <SelectItem value="price-low">Price: Low → High</SelectItem>
                    <SelectItem value="price-high">Price: High → Low</SelectItem>
                    <SelectItem value="quality">Quality</SelectItem>
                  </SelectContent>
                </Select>
              </>
            }
          />

          {catalogLoading ? (
            <div className="py-12 text-center text-muted-foreground">Loading equipment…</div>
          ) : catalogError ? (<div role="alert">Catalogue unavailable. <Button variant="outline" onClick={() => void retryCatalog()}>Retry</Button></div>) : filteredCatalog.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">No gear matches these filters.</CardContent></Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredCatalog.map((item) => {
                const owned = inventory.some((entry) => entry.equipment_id === item.id);
                const canAfford = (profile?.cash || 0) >= item.base_price;
                const stock = (item as any).stock_quantity;
                const soldOut = stock != null && stock <= 0;
                return (
                  <Card key={item.id} className={cn("overflow-hidden", soldOut && "opacity-60")}>
                    <div className="h-36 overflow-hidden bg-muted/30">
                      {uiV2Class ? <ArtworkFrame format="tile" fit="contain" className="h-full w-full" alt={item.name}
                        src={getGearImage(item.category, item.subcategory)} /> : <img src={getGearImage(item.category, item.subcategory)} alt={item.name} loading="lazy" className="h-full w-full object-contain" />}
                    </div>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0"><CardTitle className="break-words text-base">{item.name}</CardTitle><CardDescription>{item.brand || item.subcategory?.replace(/_/g, " ")}</CardDescription></div>
                        <Badge className={cn(rarityColors[item.rarity?.toLowerCase() || "common"])}>{item.rarity}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <RoleFit item={item} role={bandRole} />
                      <div className="flex justify-between text-xs text-muted-foreground"><span>Quality <strong className="text-foreground">{item.quality_rating}/10</strong></span><span>Durability <strong className="text-foreground">{item.durability}</strong></span></div>
                      {item.stat_boosts && Object.keys(item.stat_boosts).length > 0 && renderStatBoosts(item.stat_boosts)}
                      <Separator />
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold">{formatCurrency(item.base_price)}</div>
                        <Button size="sm" onClick={() => purchaseEquipment(item.id)} disabled={inventoryUnavailable || owned || soldOut || !canAfford || isPurchasing}>
                          {soldOut ? "Sold out" : inventoryUnavailable ? "Checking ownership" : owned ? "Owned" : profile?.cash == null ? "Balance unavailable" : canAfford ? "Buy" : "Can't afford"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="marketplace" className="space-y-6">
          <Tabs defaultValue="browse" className="space-y-4">
            <SummaryTabsList label="Gear sections" className="grid-cols-2 md:grid-cols-3">
              <SummaryTab tab="browse" title="Browse Used Gear" icon={LayoutGrid} />
              <SummaryTab tab="my-listings" title="My Listings" icon={LayoutGrid} />
              <SummaryTab tab="purchases" title="Purchase History" icon={LayoutGrid} />
            </SummaryTabsList>
            <TabsContent value="browse"><GearMarketplaceBrowser /></TabsContent>
            <TabsContent value="my-listings"><GearMarketplaceListings /></TabsContent>
            <TabsContent value="purchases"><GearMarketplacePurchases /></TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          {profileId && !inventoryLoading && !inventoryError && <StagecraftInstrumentCollection profileId={profileId} inventory={inventory} />}
          {inventoryLoading ? (
            <div className="py-12 text-center text-muted-foreground">Loading your gear…</div>
          ) : inventoryError ? (<div role="alert">Owned gear unavailable. <Button variant="outline" onClick={() => void retryInventory()}>Retry</Button></div>) : inventory.length === 0 ? (
            <Card><CardContent className="py-12 text-center"><Package className="mx-auto mb-4 h-14 w-14 text-muted-foreground" /><p className="text-muted-foreground">You don't own any personal gear yet.</p></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {inventory.map((item) => (
                <Card key={item.id} className={cn(item.is_equipped && "border-primary/50")}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      {uiV2Class && <GearArtwork {...item.equipment}/>}
                      <div><CardTitle className="text-lg break-words">{item.equipment.name}</CardTitle><CardDescription className="capitalize">{item.equipment.category}</CardDescription></div>
                      {item.is_equipped && <Badge>Equipped</Badge>}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <RoleFit item={item.equipment} role={bandRole} />
                    <div><div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">Condition</span><span className="font-semibold">{item.condition == null ? "Unknown" : `${item.condition}%`}</span></div>{item.condition != null && <Progress value={item.condition} aria-label={`${item.equipment.name} condition`} />}</div>
                    {renderStatBoosts(item.equipment.stat_boosts)}
                    <LuthieryBuildDetails item={item} />
                    <Separator />
                    <div className="flex gap-2">
                      <Button className="flex-1" size="sm" variant={item.is_equipped ? "outline" : "default"} onClick={() => handleEquip(item, !item.is_equipped)} disabled={isUpdating}>{item.is_equipped ? "Unequip" : "Equip"}</Button>
                      {item.condition != null && item.condition < 100 && <Button size="sm" variant="outline" aria-label={`Maintain ${item.equipment.name}`} onClick={() => maintainEquipment(item.id)} disabled={isMaintaining || profile?.cash == null || profile.cash < Math.floor(item.equipment.base_price * 0.1)}><Wrench className="h-4 w-4 mr-1" />{formatCurrency(Math.floor(item.equipment.base_price * 0.1))}</Button>}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="equipped" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Active personal rig</CardTitle><CardDescription>This is the gear currently equipped on your character. Only items matching <strong>{bandRole || "your band role"}</strong> contribute to the live musician-role bonus.</CardDescription></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border p-3"><div className="text-xs text-muted-foreground">Equipped</div><div className="text-2xl font-bold">{equippedItems.length}</div></div>
              <div className="rounded-md border p-3"><div className="text-xs text-muted-foreground">Active for role</div><div className="text-2xl font-bold">{roleActiveEquipped.length}</div></div>
              <div className="rounded-md border p-3"><div className="text-xs text-muted-foreground">Role bonus</div><div className="text-2xl font-bold">+{equippedRoleBonus}%</div><div className="text-xs text-muted-foreground">combined cap +50%</div></div>
            </CardContent>
          </Card>

          {inventoryLoading ? <p role="status">Loading equipped gear…</p> : inventoryError ? <div role="alert">Equipped gear unavailable. <Button variant="outline" onClick={() => void retryInventory()}>Retry</Button></div> : equippedItems.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">No personal gear currently equipped.</CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {equippedItems.map((item) => (
                <Card key={item.id} className={cn(personalGearMatchesRole(item.equipment.category, (item.equipment as any).subcategory, bandRole) ? "border-primary/50" : "border-muted")}>
                  {uiV2Class && <GearArtwork {...item.equipment}/>}
                  <CardHeader className="pb-2"><CardTitle className="text-lg">{item.equipment.name}</CardTitle><CardDescription className="capitalize">{item.equipment.category}</CardDescription></CardHeader>
                  <CardContent className="space-y-3">
                    <RoleFit item={item.equipment} role={bandRole} />
                    {renderStatBoosts(item.equipment.stat_boosts)}
                    <LuthieryBuildDetails item={item} />
                    <Button size="sm" variant="outline" className="w-full" onClick={() => handleEquip(item, false)} disabled={isUpdating}>Unequip</Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="maintenance" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Personal Gear Maintenance</CardTitle><CardDescription>Condition is tracked separately from the role-fit bonus shown above. Maintain worn gear to keep it ready for systems that use condition and reliability. Maintenance costs 10% of base price.</CardDescription></CardHeader>
          </Card>
          {inventoryLoading ? <p role="status">Checking gear condition…</p> : inventoryError ? <div role="alert">Gear condition unavailable. <Button variant="outline" onClick={() => void retryInventory()}>Retry</Button></div> : needsMaintenance.length === 0 ? (
            <Card><CardContent className="py-12 text-center"><Wrench className="mx-auto mb-4 h-14 w-14 text-muted-foreground" /><p className="text-muted-foreground">{unknownConditionCount > 0 ? `Condition is unknown for ${unknownConditionCount} item(s). No verified item is below 70%.` : inventory.length === 0 ? "No personal gear to maintain." : "No personal gear is below the 70% maintenance threshold."}</p></CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {needsMaintenance.map((item) => {
                const cost = Math.floor(item.equipment.base_price * 0.1);
                const condition = item.condition ?? 0;
                const canAfford = (profile?.cash || 0) >= cost;
                return (
                  <Card key={item.id} className={cn(condition < 30 && "border-destructive")}>
                    <CardHeader className="pb-3"><div className="flex items-start justify-between"><div><CardTitle className="text-lg">{item.equipment.name}</CardTitle><CardDescription className="capitalize">{item.equipment.category}</CardDescription></div>{condition < 30 && <Badge variant="destructive">Critical</Badge>}</div></CardHeader>
                    <CardContent className="space-y-3">
                      <RoleFit item={item.equipment} role={bandRole} compact />
                      <div><div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">Condition</span><span className="font-semibold">{condition}%</span></div><Progress value={condition} aria-label={`${item.equipment.name} condition`} /></div>
                      <div className="rounded-md bg-muted p-3"><div className="text-xs text-muted-foreground">Maintenance cost</div><div className="text-xl font-bold">{formatCurrency(cost)}</div></div>
                      <Button className="w-full" onClick={() => maintainEquipment(item.id)} disabled={!canAfford || isMaintaining}>{canAfford ? "Maintain" : "Can't afford"}</Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
}
