import { useQuery } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";
import { RoomChat } from "@/features/roleplay/RoomChat";
import { Button } from "@/components/ui/button";

export function CityChatChannel() {
  const { profileId, userId } = useActiveProfile();
  const city = useQuery({
    queryKey: ["chat-current-city", userId, profileId],
    enabled: !!userId && !!profileId,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
    staleTime: 0,
    queryFn: async () => {
      if (!profileId || !userId) return null;
      const { data, error } = await (supabase as any).from("profiles")
        .select("current_city_id, city:cities!profiles_current_city_id_fkey(name)")
        .eq("id", profileId).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return data as { current_city_id: string | null; city: { name: string } | null } | null;
    },
  });
  if (!profileId || !userId) return <p className="p-3 text-xs text-muted-foreground">Choose a character to join city chat.</p>;
  if (city.isError) return <div role="alert" className="p-3 text-xs">Could not load your current city. <Button size="sm" variant="outline" onClick={() => void city.refetch()}>Retry</Button></div>;
  if (city.isLoading || city.isPending) return <p role="status" className="p-3 text-xs text-muted-foreground">Finding your city…</p>;
  if (!city.data?.current_city_id) return <p className="p-3 text-xs text-muted-foreground">Travel to a city to join local chat.</p>;
  const roomKey = `city:${city.data.current_city_id}`;
  return <RoomChat key={JSON.stringify([userId, profileId, roomKey])} roomKey={roomKey} title={`${city.data.city?.name ?? "City"} Chat`} subtitle="Local street talk · messages visible for 24 hours" embedded />;
}
