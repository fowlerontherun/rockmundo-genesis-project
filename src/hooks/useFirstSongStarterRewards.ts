import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface FirstSongStarterRewards {
  eligible: boolean;
  writingComplete?: boolean;
  songId?: string | null;
  songTitle?: string | null;
  drinkAvailable?: boolean;
  rehearsalPercent?: number;
  passAvailable?: boolean;
  passUsed?: boolean;
  bookingId?: string | null;
}

const key = (profileId?: string | null) => ["first-song-starter-rewards", profileId];

export function useFirstSongStarterRewards(profileId?: string | null) {
  const queryClient = useQueryClient();
  const rewards = useQuery({
    queryKey: key(profileId),
    enabled: Boolean(profileId),
    retry: false,
    staleTime: 0,
    // A reserved session can complete on the server while the player stays on this page.
    refetchInterval: (query) => query.state.data?.eligible && !query.state.data.writingComplete ? 30_000 : false,
    queryFn: async (): Promise<FirstSongStarterRewards> => {
      const { data, error } = await (supabase as any).rpc("get_first_song_starter_rewards", {
        p_profile_id: profileId,
      });
      // Frontend may ship before the reviewed SQL is deployed. Do not advertise
      // rewards that the server does not currently support.
      if (error?.code === "PGRST202" || error?.code === "42883") return { eligible: false };
      if (error) throw error;
      return data as FirstSongStarterRewards;
    },
  });
  const redeemDrink = useMutation({
    mutationFn: async (songId: string): Promise<FirstSongStarterRewards> => {
      if (!profileId) throw new Error("Select a character first.");
      const { data, error } = await (supabase as any).rpc("redeem_first_song_rehearsal_drink", {
        p_profile_id: profileId, p_song_id: songId,
      });
      if (error) throw new Error(error.message);
      return data as FirstSongStarterRewards;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(key(profileId), data);
      void queryClient.invalidateQueries({ queryKey: key(profileId) });
    },
  });
  return { rewards, redeemDrink };
}
