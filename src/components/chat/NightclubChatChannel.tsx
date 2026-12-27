import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";
import { RoomChat } from "@/features/roleplay/RoomChat";
import { Button } from "@/components/ui/button";

export type NightclubRoom = { id: string; name: string; expiresAt: string | null };

export function availableNightclubRooms(
  presence: ReadonlyArray<{ club_id: string; expires_at: string | null }>,
  clubs: ReadonlyArray<{ id: string; name: string }>,
  now: number,
): NightclubRoom[] {
  const names = new Map(clubs.map(club => [club.id, club.name]));
  const seen = new Set<string>();
  return presence.flatMap(row => {
    const name = names.get(row.club_id);
    if (!name || seen.has(row.club_id) || (row.expires_at !== null && !(Date.parse(row.expires_at) > now))) return [];
    seen.add(row.club_id);
    return [{ id: row.club_id, name, expiresAt: row.expires_at }];
  });
}

export function NightclubChatChannel() {
  const { profileId, userId } = useActiveProfile();
  return <ScopedNightclubChat key={JSON.stringify([userId, profileId])} profileId={profileId} userId={userId} />;
}

function ScopedNightclubChat({ profileId, userId }: { profileId: string | null; userId: string | null }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rooms = useQuery({
    queryKey: ["chat-current-nightclubs", userId, profileId],
    enabled: !!profileId && !!userId,
    staleTime: 0,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      if (!profileId || !userId) return [];
      const { data: profile, error: profileError } = await supabase.from("profiles")
        .select("current_city_id").eq("id", profileId).eq("user_id", userId).maybeSingle();
      if (profileError) throw profileError;
      if (!profile?.current_city_id) return [];
      // Discover only this character's existing attendance; never enter a club
      // or extend its attendance simply because chat was opened.
      const { data, error } = await (supabase as any).from("club_presence")
        .select("club_id,expires_at").eq("profile_id", profileId)
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
        .order("entered_at", { ascending: false }).limit(50);
      if (error) throw error;
      const presence = (data ?? []) as Array<{ club_id: string; expires_at: string | null }>;
      if (!presence.length) return [];
      const { data: clubs, error: clubError } = await supabase.from("city_night_clubs")
        .select("id,name").eq("city_id", profile.current_city_id)
        .in("id", [...new Set(presence.map(row => row.club_id))]);
      if (clubError) throw clubError;
      return availableNightclubRooms(presence, (clubs ?? []).map(club => ({ id: club.id, name: club.name ?? "Nightclub" })), Date.now());
    },
  });
  if (!profileId || !userId) return <p className="p-3 text-xs text-muted-foreground">Choose a character to join nightclub chat.</p>;
  if (rooms.isError) return <div role="alert" className="p-3 text-xs">Could not load your nightclub sessions. <Button size="sm" variant="outline" onClick={() => void rooms.refetch()}>Retry</Button></div>;
  if (rooms.isPending) return <p role="status" className="p-3 text-xs">Finding your nightclub sessions…</p>;
  const available = (rooms.data ?? []).filter(room => room.expiresAt === null || Date.parse(room.expiresAt) > Date.now());
  const selected = available.find(room => room.id === selectedId) ?? available[0];
  if (!selected) return <div className="space-y-3 p-3 text-xs text-muted-foreground">
    <p>Enter a nightclub in your current city to unlock its chat. Your session must still be active.</p>
    <Button asChild size="sm" variant="outline"><Link to="/nightclubs">Browse nightclubs</Link></Button>
  </div>;
  const roomKey = `club:${selected.id}`;
  return <div className="flex min-h-0 flex-1 flex-col">
    {available.length > 1 && <label className="flex shrink-0 items-center gap-2 border-b p-2 text-xs">Nightclub
      <select className="min-w-0 flex-1 rounded border bg-background p-1.5" value={selected.id} onChange={event => setSelectedId(event.target.value)}>
        {available.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
      </select>
    </label>}
    <RoomChat key={JSON.stringify([userId, profileId, roomKey])} roomKey={roomKey} title={`${selected.name} Chat`} subtitle="Active nightclub sessions · messages visible for 24 hours" embedded />
  </div>;
}
