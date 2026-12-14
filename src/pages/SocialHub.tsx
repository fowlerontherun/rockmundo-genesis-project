import { Suspense, lazy, useMemo } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import HubLayout from "@/components/hub/HubLayout";
import { socialHubNavigation } from "@/config/hubNavigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarPlus, FileSignature, Gift, Loader2, Users, MessageSquare, Compass, Inbox, Newspaper, Music2, Share2 } from "lucide-react";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useFriendships } from "@/features/relationships/hooks/useFriendships";
import { MessagesTab } from "@/features/social-hub/components/MessagesTab";
import { InvitesInbox } from "@/features/social-hub/components/InvitesInbox";
import { SocialContractsPanel } from "@/features/social-hub/components/SocialContractsPanel";
import CommunityRewards from "@/features/community-rewards/CommunityRewards";
import { useIncomingInvites, useInviteRealtime } from "@/hooks/useSocialInvites";
import { useTwaaterTrending } from "@/hooks/useTwaaterTrending";

const Relationships = lazy(() => import("./Relationships"));
const PlayerSearch = lazy(() => import("./PlayerSearch"));
const BandFinder = lazy(() => import("./BandFinder"));

const Fallback = () => (
  <div className="flex h-40 items-center justify-center text-muted-foreground">
    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading Social page…
  </div>
);

function SocialOverview({ profileId }: { profileId: string | null | undefined }) {
  const { friendships, loading: friendshipsLoading, error: friendshipError, refresh: retryFriends } = useFriendships(profileId ?? null);
  const incoming = useIncomingInvites(profileId);
  const { trendingTopics, isLoading: trendingLoading, error: trendingError, refetch: retryTrending } = useTwaaterTrending();

  const acceptedFriends = useMemo(() => friendships.filter((f) => f.friendship.status === "accepted"), [friendships]);
  const pendingFriendRequests = useMemo(
    () => friendships.filter((f) => f.friendship.status === "pending" && !f.isRequester),
    [friendships],
  );
  const pendingInvites = useMemo(() => (incoming.data ?? []).filter((i) => i.status === "pending"), [incoming.data]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Social summary">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Friends</CardTitle><CardDescription>Accepted contacts</CardDescription></CardHeader><CardContent><div className="text-xl xl:text-2xl font-semibold tabular-nums break-words">{friendshipsLoading ? "…" : friendshipError ? "Unavailable" : acceptedFriends.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Friend requests</CardTitle><CardDescription>Waiting for you</CardDescription></CardHeader><CardContent><div className="text-xl xl:text-2xl font-semibold tabular-nums break-words">{friendshipsLoading ? "…" : friendshipError ? "Unavailable" : pendingFriendRequests.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Invitations</CardTitle><CardDescription>Open social invites</CardDescription></CardHeader><CardContent><div className="text-xl xl:text-2xl font-semibold tabular-nums break-words">{incoming.isLoading ? "…" : incoming.isError ? "Unavailable" : pendingInvites.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Twaater trends</CardTitle><CardDescription>Current topics</CardDescription></CardHeader><CardContent><div className="text-xl xl:text-2xl font-semibold tabular-nums break-words">{trendingLoading ? "…" : trendingError ? "Unavailable" : trendingTopics.length}</div></CardContent></Card>
      </div>

      {(pendingFriendRequests.length > 0 || pendingInvites.length > 0) && <Card className="border-primary/30"><CardContent className="flex flex-wrap items-center gap-2 p-4"><p className="mr-auto text-sm font-medium">Requests waiting for your response</p>{pendingFriendRequests.length > 0 && <Button asChild size="sm"><Link to="/social/friends">Friend requests ({pendingFriendRequests.length})</Link></Button>}{pendingInvites.length > 0 && <Button asChild size="sm" variant="outline"><Link to="/social/invitations">Invitations ({pendingInvites.length})</Link></Button>}</CardContent></Card>}
      <Card>
        <CardHeader>
          <CardTitle>Start connecting</CardTitle>
          <CardDescription>Find musicians, start conversations and share your music.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild><Link to="/social/players"><Compass className="mr-2 h-4 w-4" />Find players</Link></Button>
          <Button asChild><Link to="/social/share-studio"><Share2 className="mr-2 h-4 w-4" />Share Studio</Link></Button>
          <Button asChild variant="outline"><Link to="/social/referrals"><Gift className="mr-2 h-4 w-4" />Invite friends</Link></Button>
          <Button asChild><Link to="/social/roleplay"><MessageSquare className="mr-2 h-4 w-4" />Roleplay &amp; scenes</Link></Button>
          <Button asChild variant="outline"><Link to="/social/messages"><MessageSquare className="mr-2 h-4 w-4" />Open messages</Link></Button>
          <Button asChild variant="outline"><Link to="/social/friends"><Users className="mr-2 h-4 w-4" />View friends</Link></Button>
          <Button asChild variant="outline"><Link to="/social/contracts"><FileSignature className="mr-2 h-4 w-4" />Contracts</Link></Button>
          <Button asChild variant="outline"><Link to="/social/twaater"><Newspaper className="mr-2 h-4 w-4" />Open Twaater</Link></Button>
          <Button asChild variant="outline"><Link to="/social/recruitment"><Music2 className="mr-2 h-4 w-4" />Browse recruitment</Link></Button>
          <Button asChild variant="outline"><Link to="/social/activities"><CalendarPlus className="mr-2 h-4 w-4" />Plan activity</Link></Button>
          {pendingInvites.length > 0 && <Button asChild variant="secondary"><Link to="/social/invitations"><Inbox className="mr-2 h-4 w-4" />Review invitations</Link></Button>}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Requests and invitations</CardTitle><CardDescription>Friend requests and social invites are surfaced here; each workflow remains in its original system.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {(friendshipError || incoming.isError) && <div role="alert" className="text-sm">Some requests could not be verified. <Button size="sm" variant="outline" onClick={() => { void retryFriends(); void incoming.refetch(); }}>Retry</Button></div>}
            {!friendshipsLoading && !incoming.isLoading && !friendshipError && !incoming.isError && pendingFriendRequests.length === 0 && pendingInvites.length === 0 ? <p className="text-sm text-muted-foreground">No pending social requests. You can search for players or browse recruitment to meet more musicians.</p> : null}
            {pendingFriendRequests.slice(0, 3).map((f) => <div key={f.friendship.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span>{f.otherProfile?.display_name ?? f.otherProfile?.username ?? "Player"} sent a friend request.</span><Button asChild size="sm" variant="outline"><Link to="/social/friends">Review</Link></Button></div>)}
            {pendingInvites.slice(0, 3).map((i) => <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span>{i.kind} invitation received.</span><Button asChild size="sm" variant="outline"><Link to="/social/invitations">Review</Link></Button></div>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Twaater activity</CardTitle><CardDescription>Trending topics from the existing Twaater feed.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {trendingError ? <div role="alert" className="text-sm">Trends unavailable. <Button size="sm" variant="outline" onClick={() => void retryTrending()}>Retry</Button></div> : trendingLoading ? <p className="text-sm text-muted-foreground">Loading Twaater trends…</p> : trendingTopics.length === 0 ? <p className="text-sm text-muted-foreground">No Twaater topics are trending yet. Open Twaater to post or explore.</p> : trendingTopics.slice(0, 8).map((topic) => <Button key={topic.tag} asChild size="sm" variant="outline"><Link to={`/twaater/tag/${encodeURIComponent(topic.tag.replace(/^#/, ""))}`}>{topic.tag}</Link></Button>)}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function SocialHub() {
  const { pathname, search } = useLocation();
  const { profileId, profile } = useActiveProfile();
  useInviteRealtime(profileId);

  const legacyParams = new URLSearchParams(search);
  const legacyTab = legacyParams.get("tab");
  const isRewardsTab = (pathname === "/social" && legacyTab === "rewards") || pathname === "/social/referrals";

  if (pathname === "/social" && legacyTab === "rewards") {
    legacyParams.delete("tab");
    const preservedSearch = legacyParams.toString();
    return <Navigate to={`/social/referrals${preservedSearch ? `?${preservedSearch}` : ""}`} replace />;
  }

  if (pathname === "/social" && legacyTab && !isRewardsTab) {
    const tabTargets: Record<string, string> = {
      friends: "/social/friends",
      messages: "/social/messages",
      discover: "/social/players",
      players: "/social/players",
      invites: "/social/invitations",
      invitations: "/social/invitations",
      contracts: "/social/contracts",
    };
    legacyParams.delete("tab");
    const preservedSearch = legacyParams.toString();
    const target = tabTargets[legacyTab] ?? "/social";
    return <Navigate to={`${target}${preservedSearch ? `?${preservedSearch}` : ""}`} replace />;
  }

  const child = pathname.replace(/\/$/, "").split("/")[2] ?? "overview";
  const content = isRewardsTab ? <CommunityRewards profileId={profileId} profileName={profile?.display_name ?? profile?.username ?? "selected character"} />
    : child === "friends" ? <Suspense fallback={<Fallback />}><Relationships /></Suspense>
    : child === "messages" ? <MessagesTab myProfileId={profileId} />
    : child === "players" ? <Suspense fallback={<Fallback />}><PlayerSearch /></Suspense>
    : child === "invitations" ? <InvitesInbox profileId={profileId} />
    : child === "contracts" ? <SocialContractsPanel />
    : child === "recruitment" ? <Suspense fallback={<Fallback />}><BandFinder /></Suspense>
    : <SocialOverview profileId={profileId} />;

  return (
    <HubLayout
      title="Community"
      description="Meet musicians, connect with friends, join bands and share your career."
      icon={Users}
      overviewPath="/social"
      navigation={socialHubNavigation}
      actions={[{ label: "Share Studio", path: "/social/share-studio", icon: Share2 }, { label: "Invite friends", path: "/social/referrals", icon: Gift }, { label: "Find players", path: "/social/players", icon: Compass }, { label: "Messages", path: "/social/messages", icon: MessageSquare }]}
    >
      {content}
    </HubLayout>
  );
}
