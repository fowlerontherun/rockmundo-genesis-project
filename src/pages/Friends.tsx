import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";
import { LiveWorkspaceHeader } from "@/components/gig/LiveWorkspaceHeader";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router-dom";
import { Heart, Search, Users, Inbox, Send, Sparkles, Clock } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FriendCard } from "@/components/friends/FriendCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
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
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab = requested && ["friends", "incoming", "outgoing", "suggested", "recent"].includes(requested) ? requested : "friends";
  const switchTab = (value: string) => { const next = new URLSearchParams(params); next.set("tab", value); setParams(next, { replace: true }); };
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
  return <FMPageScaffold className={uiV2Class} title="Friends" subtitle="Manage friend requests, connections, mutual friends and suggested social links." icon={Heart} backTo="/social" backLabel="Back to Social">
    {uiV2Class && <LiveWorkspaceHeader eyebrow="My Life / Friends" ariaLabel="Friend overview" title="Friends and requests" description="Manage accepted connections, invitations and eligible suggestions." scene="relationships" metrics={[{label:"Accepted",value:counts.isLoading || counts.isError ? null : counts.data?.friends ?? null},{label:"Incoming",value:counts.isLoading || counts.isError ? null : counts.data?.incoming ?? null},{label:"Sent",value:counts.isLoading || counts.isError ? null : counts.data?.outgoing ?? null}]} secondaryHref="/social/relationships?tab=network" secondaryLabel="My circles" />}
    <div className="space-y-4"><Button asChild variant="outline" size="sm"><Link to="/social/relationships?tab=network">Open relationships, family & Frinder</Link></Button><div className="flex flex-wrap items-center gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="min-h-11 pl-9" aria-label="Search friends" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, band, city, instrument or role" /></div>{search && <Button variant="outline" onClick={() => setSearch("")}>Clear search</Button>}</div>
      <Tabs value={tab} onValueChange={switchTab}><SummaryTabsList label="Friend management sections" className="grid-cols-2 xl:grid-cols-5">
        <SummaryTab tab="friends" title="Friends" icon={Users} value={counts.isLoading ? "Loading…" : counts.isError ? "Unavailable" : counts.data?.friends ?? "Unavailable"} />
        <SummaryTab tab="incoming" title="Incoming" icon={Inbox} value={counts.isLoading ? "Loading…" : counts.isError ? "Unavailable" : counts.data?.incoming ?? "Unavailable"} />
        <SummaryTab tab="outgoing" title="Sent" icon={Send} value={counts.isLoading ? "Loading…" : counts.isError ? "Unavailable" : counts.data?.outgoing ?? "Unavailable"} />
        <SummaryTab tab="suggested" title="Suggested" icon={Sparkles} value={friends.suggestions.isLoading ? "Loading…" : friends.suggestions.isError ? "Unavailable" : friends.suggestions.data?.length ?? "Unavailable"} />
        <SummaryTab tab="recent" title="Recently added" icon={Clock} description="Latest connections" />
      </SummaryTabsList>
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
