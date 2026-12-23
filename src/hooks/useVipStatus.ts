import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";

export interface VipSubscription {
  id: string;
  user_id: string;
  status: string;
  subscription_type: 'trial' | 'paid' | 'gifted';
  starts_at: string;
  expires_at: string;
  stripe_subscription_id: string | null;
  gifted_by_admin_id: string | null;
  gift_message: string | null;
  created_at: string;
}

export interface VipStatus {
  isVip: boolean;
  subscriptionType: 'trial' | 'paid' | 'gifted' | null;
  expiresAt: Date | null;
  daysRemaining: number | null;
  subscription: VipSubscription | null;
}

export const useVipStatus = (enabled = true) => {
  const { userId } = useActiveProfile();

  return useQuery({
    queryKey: ["vip-status", userId],
    queryFn: async (): Promise<VipStatus> => {
      if (!userId) {
        return {
          isVip: false,
          subscriptionType: null,
          expiresAt: null,
          daysRemaining: null,
          subscription: null,
        };
      }

      // Pull any paid Stripe subscription into the game before reading VIP status,
      // so purchases show up even if the payment notification was missed.
      try {
        await supabase.functions.invoke("sync-vip-subscription");
      } catch (syncError) {
        console.warn("[useVipStatus] VIP sync failed", syncError);
      }

      const checkedAt = new Date().toISOString();
      const { data, error } = await supabase
        .from("vip_subscriptions")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .lte("starts_at", checkedAt)
        .gt("expires_at", checkedAt)
        .order("expires_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error("Error fetching VIP status:", error);
        throw error;
      }

      if (!data) {
        return {
          isVip: false,
          subscriptionType: null,
          expiresAt: null,
          daysRemaining: null,
          subscription: null,
        };
      }

      const expiresAt = new Date(data.expires_at);
      const now = new Date();
      const daysRemaining = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      return {
        isVip: true,
        subscriptionType: data.subscription_type as 'trial' | 'paid' | 'gifted',
        expiresAt,
        daysRemaining,
        subscription: data as VipSubscription,
      };
    },
    enabled: enabled && !!userId,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
};
