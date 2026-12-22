import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type ChildInteractionType =
  | "feed"
  | "sleep"
  | "play"
  | "teach_skill"
  | "outing"
  | "comfort"
  | "homework"
  | "talk"
  | "allowance"
  | "hobby"
  | "discipline";

export interface ChildInteraction {
  id: string;
  child_id: string;
  parent_profile_id: string;
  interaction_type: string;
  effects: Record<string, unknown> & {
    base?: Record<string, number>;
    trait_delta?: Record<string, number>;
    synergy_delta?: Record<string, number>;
    final?: Record<string, number>;
    traits?: string[];
    synergies?: Array<{ key: string; label: string; flavor?: string; bonus?: Record<string, number> }>;
  };
  notes: string | null;
  created_at: string;
}

export function useChildInteractions(childId: string, profileId: string) {
  return useQuery({
    queryKey: ["child-interactions", childId, profileId],
    enabled: !!childId && !!profileId,
    queryFn: async (): Promise<ChildInteraction[]> => {
      if (!childId) return [];
      const { data, error } = await supabase
        .from("child_interactions")
        .select("*")
        .eq("child_id", childId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as unknown as ChildInteraction[];
    },
  });
}

export function useApplyChildInteraction(childId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { type: ChildInteractionType; notes?: string }) => {
      if (!childId) throw new Error("Missing child id");
      const { data, error } = await supabase.rpc("apply_child_interaction", {
        p_child_id: childId,
        p_interaction_type: params.type,
        p_notes: params.notes ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      const effects = data?.effects as ChildInteraction["effects"] | undefined;
      const synergies = Array.isArray(effects?.synergies) ? effects.synergies : [];
      if (synergies.length > 0) {
        for (const s of synergies) {
          toast.success(`✨ Synergy: ${s.label}`, { description: s.flavor ?? undefined });
        }
      } else {
        toast.success("Interaction logged");
      }
      qc.invalidateQueries({ queryKey: ["child-interactions", childId] });
      qc.invalidateQueries({ queryKey: ["family-timeline-interactions"] });
      qc.invalidateQueries({ queryKey: ["player-children"] });
      qc.invalidateQueries({ queryKey: ["player-child", childId] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to log interaction");
    },
  });
}

export function usePlayerChild(childId: string | undefined, profileId: string | null) {
  return useQuery({
    queryKey: ["player-child", childId, profileId],
    enabled: !!childId && !!profileId,
    queryFn: async () => {
      if (!childId || !profileId) return null;
      const { data, error } = await supabase
        .from("player_children")
        .select("*")
        .eq("id", childId)
        .or(`parent_a_id.eq.${profileId},parent_b_id.eq.${profileId}`)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}
