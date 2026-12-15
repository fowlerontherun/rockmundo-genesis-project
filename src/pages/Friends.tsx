import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Heart, Search, Users } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FriendCard } from "@/components/friends/FriendCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFriends, useFriendRequests } from "@/hooks/usePlayerConnections";
import { sendConnectionRequest } from "@/integrations/supabase/playerConnections";
import { useActiveProfile } from "@/hooks/useActiveProfile";

function FriendSection({ kind, search }: { kind: "friends" | "incoming" | "outgoing" | "recent"; search: string }) {
  const friends = useFriends(kind, search);
  const { profileId } = useActiveProfile();
  if (friends.isLoading) return <Card><CardContent className="p-6" aria-live="polite">Loading connections…</CardContent></Card>;
  if (friends.isError) return <Card role="alert"><CardContent className="p-6 text-destructive">Friends page unavailable. <Button variant="outline" onClick={() => void friends.refetch()}>Retry</Button></CardContent></Card>;
  const rows = friends.data ?? [];
  if (!rows.length) return <Card><CardContent className="space-y-3 p-6 text-center"><Users className="mx-auto h-8 w-8 text-muted-foreground" /><p className="font-medium">{search.trim() ? "No connections match your search." : `No ${kind === "incoming" ? "incoming requests" : kind === "outgoing" ? "sent requests" : kind === "recent" ? "recently added friends" : "friends"} yet.`}</p><Button asChild><Link to="/community/players">Discover players</Link></Button></CardContent></Card>;
  return <div className="space-y-3">{rows.map((friend) => <FriendCard key={friend.friendshipId} friend={friend} myProfileId={profileId} context={kind === "incoming" ? "incoming" : kind === "outgoing" ? "outgoing" : "friend"} disabled={friends.act.isPending} onAccept={() => friends.act.mutate({ friendshipId: friend.friendshipId, status: "accepted" })} onDecline={() => friends.act.mutate({ friendshipId: friend.friendshipId, status: "declined" })} onCancel={() => friends.act.mutate({ friendshipId: friend.friendshipId, status: "cancelled" })} onRemove={() => window.confirm("Remove this friend? Friends-only profile access will be lost.") && friends.act.mutate({ friendshipId: friend.friendshipId, status: "removed" })} />)}</div>;
}

export default function FriendsPage() {
  const [search, setSearch] = useState("");
  const client = useQueryClient();
  const { counts } = useFriendRequests();
  const addSuggestedFriend = async (id: string) => {
    try {
      await sendConnectionRequest(id);
      await client.invalidateQueries();
      toast.success("Friend request sent");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send friend request");
    }
  };
  const friends = useFriends("friends", search);
  return <FMPageScaffold title="Friends" subtitle="Manage friend requests, connections, mutual friends and suggested social links." icon={Heart} backTo="/social" backLabel="Back to Social">
    <div className="space-y-4"><div className="flex flex-wrap items-center gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="min-h-11 pl-9" aria-label="Search friends" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, band, city, instrument or role" /></div>{search && <Button variant="outline" onClick={() => setSearch("")}>Clear search</Button>}</div>
      <Tabs defaultValue="friends"><TabsList aria-label="Friend management sections" className="flex h-auto flex-wrap justify-start gap-1"><TabsTrigger value="friends">Friends ({counts.data?.friends ?? "—"})</TabsTrigger><TabsTrigger value="incoming">Incoming ({counts.data?.incoming ?? "—"})</TabsTrigger><TabsTrigger value="outgoing">Sent ({counts.data?.outgoing ?? "—"})</TabsTrigger><TabsTrigger value="suggested">Suggested ({friends.suggestions.data?.length ?? "—"})</TabsTrigger><TabsTrigger value="recent">Recently added</TabsTrigger></TabsList>
        <TabsContent value="friends"><FriendSection kind="friends" search={search} /></TabsContent><TabsContent value="incoming"><FriendSection kind="incoming" search={search} /></TabsContent><TabsContent value="outgoing"><FriendSection kind="outgoing" search={search} /></TabsContent><TabsContent value="recent"><FriendSection kind="recent" search={search} /></TabsContent><TabsContent value="suggested"><div className="space-y-3"><p className="text-sm text-muted-foreground">Suggestions are based on eligible connections, not the friend search above.</p>
          {friends.suggestions.isError ? (
            <Card role="alert"><CardContent className="flex flex-col gap-3 p-6">
              <p>Friend suggestions could not be verified safely. No suggestions are shown.</p>
              <Button variant="outline" onClick={() => void friends.suggestions.refetch()}>Retry suggestions</Button>
            </CardContent></Card>
          ) : friends.suggestions.isLoading ? (
            <Card><CardContent className="p-6" aria-live="polite">Checking eligible players…</CardContent></Card>
          ) : (friends.suggestions.data ?? []).length > 0 ? (
            (friends.suggestions.data ?? []).map((friend) =>
              <FriendCard key={friend.id} friend={friend} context="suggestion" onAdd={() => void addSuggestedFriend(friend.id)} />
            )
          ) : (
            <Card><CardContent className="p-6 text-center">No eligible suggestions right now.</CardContent></Card>
          )}
        </div></TabsContent>
      </Tabs></div>
  </FMPageScaffold>;
}
