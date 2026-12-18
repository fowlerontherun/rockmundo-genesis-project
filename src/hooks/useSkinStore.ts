import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { toast } from "sonner";
import type { InstrumentSkinItem } from "@/features/instrument-skins/instrumentSkin";

export interface SkinCollection {
  id: string;
  name: string;
  description: string | null;
  theme: string | null;
  banner_image_url: string | null;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface ClothingBonusConfig {
  daily_xp?: number;
  daily_ap?: number;
  performance_pct?: number;
  recording_pct?: number;
  songwriting_pct?: number;
}

export interface ClothingDetailLayer {
  id: string;
  type: "decal" | "graphic" | "text" | "patch" | "embroidery" | "trim" | "studs" | "zip" | "buttons" | "distress" | "stitching" | "badge";
  name: string;
  zone: string;
  color: string;
  secondaryColor?: string;
  text?: string;
  asset?: string;
  scale?: number;
  rotation?: number;
  opacity?: number;
  offsetX?: number;
  offsetY?: number;
  surface?: "front" | "back" | "left-sleeve" | "right-sleeve";
  widthScale?: number;
  heightScale?: number;
  fontStyle?: "block" | "punk" | "script" | "metal" | "varsity" | "clean";
  outlineColor?: string;
  letterSpacing?: number;
}

export interface ClothingItem {
  id: string;
  name: string;
  description: string | null;
  category: string;
  wearable_slot?: string | null;
  price: number | null;
  is_premium: boolean | null;
  rarity: string | null;
  color_variants: any;
  collection_id: string | null;
  release_date: string | null;
  expiry_date: string | null;
  is_limited_edition: boolean | null;
  featured: boolean | null;
  rpm_asset_id: string | null;
  curated_asset_key?: string | null;
  curated_asset_status?: 'legacy' | 'planned' | 'asset_ready' | 'validated' | 'published' | 'blocked' | null;
  supported_frames?: string[] | null;
  validation_notes?: Record<string, any> | null;
  bonus_enabled?: boolean | null;
  bonus_config?: ClothingBonusConfig | null;
  garment_config?: Record<string, any> | null;
  material_config?: Record<string, any> | null;
  pattern_config?: Record<string, any> | null;
  detail_layers?: ClothingDetailLayer[] | null;
  fit_config?: Record<string, any> | null;
  wear_config?: Record<string, any> | null;
  customization_zones?: Array<{ id: string; name: string; color?: string; playerEditable?: boolean; player_editable?: boolean }> | null;
  render_config?: Record<string, any> | null;
  variant_matrix?: Array<{ id?: string; key?: string; name: string; label?: string; primaryColor?: string; secondaryColor?: string; pattern?: string; material?: string }> | null;
  external_key?: string | null;
  schema_version?: number | null;
  import_source?: string | null;
  import_batch_id?: string | null;
  preview_status?: 'pending' | 'ready' | 'failed' | null;
  preview_manifest?: Record<string, any> | null;
  preview_generated_at?: string | null;
  last_preview_error?: string | null;
  shape_config?: Record<string, any> | null;
}

export interface OwnedSkin {
  item_id: string;
  item_type: string;
  is_equipped: boolean | null;
  selected_variant_key?: string | null;
  customization_config?: Record<string, string> | null;
}

export const useSkinCollections = () => useQuery({
  queryKey: ["skin-collections"],
  queryFn: async () => {
    const { data, error } = await supabase.from("skin_collections").select("*").eq("is_active", true).order("sort_order", { ascending: true });
    if (error) throw error;
    return data as SkinCollection[];
  },
  staleTime: 5 * 60 * 1000,
});

export const useClothingItems = (collectionId?: string, enabled = true) => useQuery({
  queryKey: ["clothing-items", collectionId],
    enabled,
  queryFn: async () => {
    let query = supabase.from("avatar_clothing_items").select("*");
    if (collectionId) query = query.eq("collection_id", collectionId);
    const { data, error } = await query.order("category").order("name");
    if (error) throw error;
    return data as unknown as ClothingItem[];
  },
  staleTime: 5 * 60 * 1000,
});

export const useStoreClothingItems = (collectionId?: string, enabled = true) => useQuery({
  queryKey: ["store-clothing-items", collectionId],
    enabled,
  queryFn: async () => {
    // Keep the PostgREST builder deliberately shallow here. The generated
    // Database type is large enough that chaining this filtered "*" query can
    // exceed TypeScript's instantiation depth during CI.
    let query: any = (supabase.from("avatar_clothing_items") as any).select("*")
      .eq("curated_asset_status", "published")
      .not("curated_asset_key", "is", null);
    if (collectionId) query = query.eq("collection_id", collectionId);
    const { data, error } = await query.order("category").order("name");
    if (error) throw error;
    return data as ClothingItem[];
  },
  staleTime: 2 * 60 * 1000,
});

export const useFeaturedItems = (enabled = true) => useQuery({
  queryKey: ["featured-items"],
    enabled,
  queryFn: async () => {
    const query: any = (supabase.from("avatar_clothing_items") as any).select("*");
    const { data, error } = await query.eq("featured", true).eq("curated_asset_status", "published").not("curated_asset_key", "is", null).order("created_at", { ascending: false }).limit(10);
    if (error) throw error;
    return data as ClothingItem[];
  },
  staleTime: 5 * 60 * 1000,
});

export const useNewArrivals = (enabled = true) => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  return useQuery({
    queryKey: ["new-arrivals"],
    enabled,
    queryFn: async () => {
      const query: any = (supabase.from("avatar_clothing_items") as any).select("*");
      const { data, error } = await query.eq("curated_asset_status", "published").not("curated_asset_key", "is", null).gte("release_date", thirtyDaysAgo.toISOString().split("T")[0]).order("release_date", { ascending: false }).limit(12);
      if (error) throw error;
      return data as ClothingItem[];
    },
    staleTime: 5 * 60 * 1000,
  });
};

export const useOwnedSkins = (targetProfileId?: string | null) => {
  const { profileId: activeProfileId } = useActiveProfile();
  const profileId = targetProfileId === undefined ? activeProfileId : targetProfileId;
  return useQuery({
    queryKey: ["owned-skins", profileId],
    queryFn: async () => {
      if (!profileId) return [] as OwnedSkin[];
      const { data, error } = await (supabase.from("player_owned_skins") as any)
        .select("item_id, item_type, is_equipped, selected_variant_key, customization_config")
        .eq("profile_id", profileId);
      if (error) throw error;
      return (data || []) as OwnedSkin[];
    },
    enabled: !!profileId,
    staleTime: 2 * 60 * 1000,
  });
};

const clothingPurchaseRequestKeys = new Map<string, string>();
export const usePurchaseSkin = () => {
  const { profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      variantKey,
      zoneColours,
    }: {
      itemId: string;
      itemType?: string;
      price?: number;
      variantKey?: string | null;
      zoneColours?: Record<string, string>;
    }) => {
      if (!profileId) throw new Error("Not authenticated");
      const purchaseKey = `${profileId}:${itemId}:${variantKey ?? ""}:${JSON.stringify(zoneColours ?? {})}`;
      let requestKey = clothingPurchaseRequestKeys.get(purchaseKey);
      if (!requestKey) { requestKey = crypto.randomUUID(); clothingPurchaseRequestKeys.set(purchaseKey, requestKey); }
      const { data, error } = await supabase.rpc('purchase_clothing_item_atomic' as any, {
        p_profile_id: profileId,
        p_item_id: itemId,
        p_idempotency_key: requestKey,
        p_variant_key: variantKey || null,
        p_zone_colors: zoneColours || {},
      } as any);
      if (error) throw error;
      return data as Record<string, any>;
    },
    onSuccess: () => {
      clothingPurchaseRequestKeys.clear();
      queryClient.invalidateQueries({ queryKey: ["owned-skins", profileId] });
      queryClient.invalidateQueries({ queryKey: ["active-profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ['equipped-rich-clothing', profileId] });
      queryClient.invalidateQueries({ queryKey: ['gig-player-appearances'] });
      toast.success("Clothing purchased successfully!");
    },
    onError: (error: Error) => {
      const message = error.message.includes('insufficient_funds') ? 'Not enough cash for this clothing item' : error.message;
      toast.error(message || "Failed to purchase item");
    },
  });
};

export const useSaveClothingCustomization = () => {
  const { profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      profileId: targetProfileId = profileId,
      itemId,
      variantKey,
      zoneColours,
      equipped = null,
    }: {
      profileId?: string | null;
      itemId: string;
      variantKey?: string | null;
      zoneColours?: Record<string, string>;
      equipped?: boolean | null;
    }) => {
      if (!targetProfileId) throw new Error('No active character');
      const { data, error } = await supabase.rpc('set_owned_clothing_customization' as any, {
        p_profile_id: targetProfileId,
        p_item_id: itemId,
        p_variant_key: variantKey || null,
        p_zone_colors: zoneColours || {},
        p_equipped: equipped,
      } as any);
      if (error) throw error;
      const persisted = Array.isArray(data) ? data[0] : data;
      // An RPC that returns no updated ownership row is not an equip success.
      // Do not show the player a false "equipped" notification or gig bonus.
      if (!persisted || typeof persisted !== 'object' || !('ownership_id' in persisted)) {
        throw new Error('The clothing change was not saved. Please retry.');
      }
      if (equipped !== null && persisted.is_equipped !== equipped) {
        throw new Error('The clothing equipment state was not saved. Please retry.');
      }
      return persisted;
    },
    onSuccess: (saved, variables) => {
      const savedProfileId = variables.profileId ?? profileId;
      // The save RPC has confirmed this exact ownership and equip state.
      // Reflect that persisted result immediately; waiting for a separate
      // PostgREST refetch caused an equipped Pumpkin Hat to remain invisible
      // while the stage endpoint or inventory refetch was slow.
      if (savedProfileId) {
        queryClient.setQueryData<OwnedSkin[]>(['owned-skins', savedProfileId], rows =>
          rows?.map(row => row.item_type === 'clothing' && row.item_id === variables.itemId
            ? {
                ...row,
                is_equipped: saved.is_equipped,
                ...(variables.variantKey !== undefined ? { selected_variant_key: variables.variantKey } : {}),
                ...(variables.zoneColours !== undefined ? { customization_config: variables.zoneColours } : {}),
              }
            : row),
        );
      }
      queryClient.invalidateQueries({ queryKey: ['owned-skins', savedProfileId] });
      queryClient.invalidateQueries({ queryKey: ['player-owned-skins', savedProfileId] });
      queryClient.invalidateQueries({ queryKey: ['equipped-rich-clothing', savedProfileId] });
      queryClient.invalidateQueries({ queryKey: ['gig-player-appearances'] });
      toast.success(
        variables.equipped === true
          ? 'Clothing saved and equipped'
          : variables.equipped === false
            ? 'Clothing saved and unequipped'
            : 'Clothing customisation saved',
      );
    },
    onError: (error: Error) => toast.error(error.message || 'Could not save clothing customisation'),
  });
};


export const useInstrumentSkinItems = (enabled = true) => useQuery({
  queryKey: ['instrument-skin-items'],
    enabled,
  queryFn: async () => {
    const { data, error } = await (supabase.from as any)('instrument_skin_items')
      .select('*')
      .eq('is_active', true)
      .order('target_instrument')
      .order('name');
    if (error) throw error;
    return (data || []) as InstrumentSkinItem[];
  },
  staleTime: 5 * 60 * 1000,
});

const instrumentPurchaseRequestKeys = new Map<string, string>();
export const usePurchaseInstrumentSkin = () => {
  const { profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      variantKey,
      zoneColours,
    }: {
      itemId: string;
      variantKey?: string | null;
      zoneColours?: Record<string, string>;
    }) => {
      if (!profileId) throw new Error('Not authenticated');
      const purchaseKey = JSON.stringify([profileId, itemId, variantKey ?? null, zoneColours ?? {}]);
      let requestKey = instrumentPurchaseRequestKeys.get(purchaseKey);
      if (!requestKey) { requestKey = crypto.randomUUID(); instrumentPurchaseRequestKeys.set(purchaseKey, requestKey); }
      const { data, error } = await (supabase.rpc as any)('purchase_instrument_skin_atomic', {
        p_profile_id: profileId,
        p_item_id: itemId,
        p_idempotency_key: requestKey,
        p_variant_key: variantKey || null,
        p_zone_colors: zoneColours || {},
      });
      if (error) throw error;
      return data as Record<string, any>;
    },
    onSuccess: (_data, variables) => {
      instrumentPurchaseRequestKeys.delete(JSON.stringify([profileId, variables.itemId, variables.variantKey ?? null, variables.zoneColours ?? {}]));
      queryClient.invalidateQueries({ queryKey: ['owned-skins', profileId] });
      queryClient.invalidateQueries({ queryKey: ['instrument-skin-items'] });
      queryClient.invalidateQueries({ queryKey: ['gig-player-appearances'] });
      queryClient.invalidateQueries({ queryKey: ['active-profile'] });
      toast.success('Instrument skin purchased');
    },
    onError: (error: Error) => {
      const message = error.message.includes('insufficient_funds') ? 'Not enough cash for this instrument skin' : error.message;
      toast.error(message || 'Could not purchase instrument skin');
    },
  });
};

export const useSaveInstrumentSkinCustomization = () => {
  const { profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      variantKey,
      zoneColours,
      equipped = null,
    }: {
      itemId: string;
      variantKey?: string | null;
      zoneColours?: Record<string, string>;
      equipped?: boolean | null;
    }) => {
      if (!profileId) throw new Error('No active character');
      const { data, error } = await (supabase.rpc as any)('set_owned_instrument_customization', {
        p_profile_id: profileId,
        p_item_id: itemId,
        p_variant_key: variantKey || null,
        p_zone_colors: zoneColours || {},
        p_equipped: equipped,
      });
      if (error) throw error;
      return Array.isArray(data) ? data[0] : data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['owned-skins', profileId] });
      queryClient.invalidateQueries({ queryKey: ['gig-player-appearances'] });
      toast.success(
        variables.equipped === true
          ? 'Instrument finish saved and equipped'
          : variables.equipped === false
            ? 'Instrument skin unequipped'
            : 'Instrument finish saved',
      );
    },
    onError: (error: Error) => toast.error(error.message || 'Could not save instrument finish'),
  });
};
