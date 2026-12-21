import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { MediaSocialHeader } from "@/components/media/MediaSocialHeader";
import { Suspense, lazy, useMemo } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { Heart } from "lucide-react";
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
    <div className={uiV2Class ? `${uiV2Class} min-w-0 space-y-3` : "space-y-4"}>
      {uiV2Class && <MediaSocialHeader scene="community" title="Music community" description="Connect with musicians, manage friendships and messages, and explore the existing social networks." links={[{label:"Twaater",to:"/twaater"},{label:"DikCok",to:"/dikcok"},{label:"Gettit",to:"/gettit"},{label:"Inbox",to:"/inbox"},{label:"Nightlife",to:"/nightclubs"}]} />}
      <section aria-label="Social overview" className="space-y-3">
        <h2 className="text-lg font-semibold">Your connections</h2>
        <OverviewGrid>
          <OverviewPanel title="Friends" icon={Users} to="/social/friends" value={friendshipsLoading ? "…" : friendshipError ? "Unavailable" : acceptedFriends.length} description="Accepted contacts" />
          <OverviewPanel title="Friend requests" icon={Heart} to="/social/friends?tab=incoming" value={friendshipsLoading ? "…" : friendshipError ? "Unavailable" : pendingFriendRequests.length} tone={!friendshipsLoading && !friendshipError && pendingFriendRequests.length > 0 ? "attention" : "default"} description="Waiting for your response" />
          <OverviewPanel title="Invitations" icon={Inbox} to="/social/invitations" value={incoming.isLoading ? "…" : incoming.isError ? "Unavailable" : pendingInvites.length} tone={!incoming.isLoading && !incoming.isError && pendingInvites.length > 0 ? "attention" : "default"} description="Open social invitations" />
          <OverviewPanel title="Twaater" icon={Newspaper} to="/social/twaater" value={trendingLoading ? "…" : trendingError ? "Unavailable" : trendingTopics.length} description="Trending topics" />
          <OverviewPanel title="My circles" icon={Users} to="/social/relationships?tab=network" description="Music scene and personal contacts" />
          <OverviewPanel title="Romance" icon={Heart} to="/social/relationships?tab=romance" description="Partners and relationship milestones" />
          <OverviewPanel title="Frinder" icon={Heart} to="/social/relationships?tab=frinder" description="Discover player and NPC dates" />
          <OverviewPanel title="Family" icon={Users} to="/social/relationships?tab=legacy" description="Family management and milestones" />
          <OverviewPanel title="Messages" icon={MessageSquare} to="/social/messages" description="Conversations" />
          <OverviewPanel title="Find players" icon={Compass} to="/social/players" description="Discover musicians" />
          <OverviewPanel title="Recruitment" icon={Music2} to="/social/recruitment" description="Find bands and members" />
          <OverviewPanel title="Activities" icon={CalendarPlus} to="/social/activities" description="Plan social activities" />
          <OverviewPanel title="Share Studio" icon={Share2} to="/social/share-studio" description="Share your music career" />
          <OverviewPanel title="Invite friends" icon={Gift} to="/social/referrals" description="Referrals and rewards" />
          <OverviewPanel title="Roleplay" icon={MessageSquare} to="/social/roleplay" description="Scenes and roleplay" />
          <OverviewPanel title="Contracts" icon={FileSignature} to="/social/contracts" description="Social agreements" />
        </OverviewGrid>
      </section>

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
