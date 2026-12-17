import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, Check, Gift, MessageCircle, MessageSquare, RefreshCw, Share2, Users, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useFriendships } from "@/features/relationships/hooks/useFriendships";
import { useIncomingInvites, useInviteRealtime, INVITE_KIND_LABELS } from "@/hooks/useSocialInvites";
import { useUnreadDirectMessageCount } from "@/hooks/useDirectMessages";
import { useRelationshipFeed } from "@/hooks/useRelationshipFeed";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";

const when = (date: string) => {
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) ? formatDistanceToNow(parsed, { addSuffix: true }) : "Recently";
};

export default function MobileSocialCheckin() {
  const navigate = useNavigate();
  const { profileId, isLoading: profileLoading, error: profileError } = useActiveProfile();
  const { friendships, loading: friendsLoading, error: friendsError, refresh, acceptRequest, declineRequest } = useFriendships(profileId);
  const invites = useIncomingInvites(profileId);
  useInviteRealtime(profileId);
  const unread = useUnreadDirectMessageCount(profileId);
  const interactions = useRelationshipFeed(5);
  const [busyRequest, setBusyRequest] = useState<string | null>(null);
  const [showAllFriends, setShowAllFriends] = useState(false);
  const [section, setSection] = useState<"requests" | "friends" | "invites" | "activity">("requests");

  const friends = friendships.filter((entry) => entry.friendship.status === "accepted" && entry.otherProfile);
  const requests = friendships.filter((entry) => entry.friendship.status === "pending" && !entry.isRequester);
  const pendingInvites = (invites.data ?? []).filter((invite) => invite.status === "pending");
  const acceptedFriendIds = new Set(friends.map((entry) => entry.otherProfile!.id));

  const respond = async (id: string, decision: "accept" | "decline") => {
    if (!profileId || busyRequest) return;
    setBusyRequest(id);
    try {
      if (decision === "accept") await acceptRequest(id);
      else await declineRequest(id);
    } catch {
      // The shared friendships hook shows the error and keeps the request available.
    } finally {
      setBusyRequest(null);
    }
  };

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Social check-in" description="Keep up with friends, conversations and invitations." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh social check-in" disabled={!profileId || friendsLoading} onClick={() => { void refresh(); void invites.refetch(); void unread.refetch(); void interactions.refetch(); }}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {profileLoading ? <SkeletonCard /> : profileError ?
      <MobileErrorState message="Your active character could not be loaded. Try again from the mobile home screen." /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character in the desktop game to see your social updates." /></MobileSectionCard> : <>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Social summary">
        <OverviewPanel title="Friends" icon={Users} value={friendsLoading ? "Loading…" : friendsError ? "Unavailable" : friends.length} description="Accepted contacts" onClick={() => setSection("friends")} />
        <OverviewPanel title="Friend requests" icon={Check} value={friendsLoading ? "Loading…" : friendsError ? "Unavailable" : requests.length} description="Awaiting your response" tone={!friendsLoading && !friendsError && requests.length > 0 ? "attention" : "default"} onClick={() => setSection("requests")} />
        <OverviewPanel title="Invitations" icon={Gift} value={invites.isLoading ? "Loading…" : invites.isError ? "Unavailable" : pendingInvites.length} description="Pending invitations" tone={!invites.isLoading && !invites.isError && pendingInvites.length > 0 ? "attention" : "default"} onClick={() => setSection("invites")} />
        <OverviewPanel title="Direct messages" icon={MessageCircle} value={unread.isLoading ? "Loading…" : unread.isError ? "Unavailable" : unread.data ?? 0} description="Unread messages" to="/mobile/chat?room=friends" />
      </div>
      <div role="group" aria-label="Social details" className="flex flex-wrap gap-2">
        {([{ id: "requests", label: "Requests" }, { id: "friends", label: "Friends" }, { id: "invites", label: "Invitations" }, { id: "activity", label: "Activity" }] as const).map(item => <Button key={item.id} type="button" size="sm" className="min-h-11" variant={section === item.id ? "default" : "outline"} aria-pressed={section === item.id} onClick={() => setSection(item.id)}>{item.label}</Button>)}
      </div>

      {section === "requests" && <MobileSectionCard title="Friend requests" subtitle="A quick way to welcome someone into your music circle.">
        {friendsLoading ? <SkeletonCard /> : friendsError ? <MobileErrorState message="Friend requests could not be loaded." onRetry={() => void refresh()} /> : !requests.length ?
          <p className="text-sm text-muted-foreground">No requests waiting for you.</p> : <div className="space-y-2">{requests.map((entry) => {
            const name = entry.otherProfile?.display_name ?? entry.otherProfile?.username ?? "Player";
            return <div key={entry.friendship.id} className="space-y-2 rounded-xl border p-3">
              <p className="text-sm font-semibold">{name} wants to be friends</p>
              <div className="grid grid-cols-2 gap-2">
                <Button className="min-h-11" disabled={!!busyRequest} onClick={() => void respond(entry.friendship.id, "accept")}><Check className="mr-1 h-4 w-4" />Accept</Button>
                <Button variant="outline" className="min-h-11" disabled={!!busyRequest} onClick={() => void respond(entry.friendship.id, "decline")}><X className="mr-1 h-4 w-4" />Decline</Button>
              </div>
            </div>;
          })}</div>}
      </MobileSectionCard>}

      {section === "friends" && <MobileSectionCard title="Your friends" subtitle="Send a quick message without opening the desktop Social hub.">
        {friendsLoading ? <SkeletonCard /> : friendsError ? <MobileErrorState message="Friends could not be loaded." onRetry={() => void refresh()} /> : !friends.length ?
          <EmptyState title="No friends yet" message="Use the desktop Social hub to discover musicians. Once connected, message them here." /> : <div className="space-y-2">
          {(showAllFriends ? friends : friends.slice(0, 6)).map((entry) => {
            const friend = entry.otherProfile!;
            const name = friend.display_name ?? friend.username ?? "Friend";
            return <button key={entry.friendship.id} type="button" aria-label={`Message ${name}`} className="flex min-h-12 w-full items-center gap-3 rounded-xl border p-2.5 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => navigate(`/mobile/conversation/${friend.id}`)}>
              <Avatar className="h-9 w-9"><AvatarImage src={friend.avatar_url ?? undefined} /><AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
              <span className="min-w-0 flex-1 break-words text-sm font-semibold">{name}</span><MessageSquare className="h-4 w-4 text-primary" aria-hidden />
            </button>;
          })}
          {friends.length > 6 && <Button variant="ghost" className="min-h-11 w-full" onClick={() => setShowAllFriends((value) => !value)}>{showAllFriends ? "Show fewer friends" : `Show all ${friends.length} friends`}</Button>}
        </div>}
      </MobileSectionCard>}

      {section === "invites" && <MobileSectionCard title="Invitations" subtitle="Upcoming invitations from other players. Accepting and scheduling stay in desktop Social.">
        {invites.isLoading ? <SkeletonCard /> : invites.isError ? <MobileErrorState message="Invitations could not be loaded." onRetry={() => void invites.refetch()} /> : !pendingInvites.length ?
          <p className="text-sm text-muted-foreground">No pending invitations.</p> : <div className="space-y-2">{pendingInvites.slice(0, 3).map((invite) => <div key={invite.id} className="flex items-start gap-2 rounded-xl border p-3">
            <Gift className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{INVITE_KIND_LABELS[invite.kind]} invitation</p>
              <p className="text-xs text-muted-foreground">Sent {when(invite.created_at)}{invite.scheduled_at ? ` · Planned ${new Date(invite.scheduled_at).toLocaleString()}` : ""}</p>
            </div><MobileStatusBadge tone="warning">Pending</MobileStatusBadge>
          </div>)}</div>}
      </MobileSectionCard>}

      {section === "activity" && <MobileSectionCard title="Recent friend interactions" subtitle="XP earned from your shared activities, not a public friends feed.">
        {interactions.isLoading ? <SkeletonCard /> : interactions.isError ? <MobileErrorState message="Recent interactions could not be loaded." onRetry={() => void interactions.refetch()} /> : !(interactions.data?.length) ?
          <p className="text-sm text-muted-foreground">No recent interactions. Say hello to a friend to get started.</p> : <div className="space-y-2">{interactions.data.map((item) => {
            const name = item.other_display_name ?? item.other_username ?? "Friend";
            const canMessage = acceptedFriendIds.has(item.other_profile_id);
            return <div key={item.id} className="flex items-start justify-between gap-2 rounded-xl border p-3">
              <div className="min-w-0"><p className="text-sm font-semibold">{item.action_type.replaceAll("_", " ")} · {name}</p><p className="text-xs text-muted-foreground">{when(item.created_at)}</p></div>
              <div className="shrink-0 text-right"><p className="text-xs font-semibold text-primary">+{item.xp_awarded} XP</p>{canMessage && <button className="mt-1 text-xs font-semibold underline" onClick={() => navigate(`/mobile/conversation/${item.other_profile_id}`)}>Message</button>}</div>
            </div>;
          })}</div>}
      </MobileSectionCard>}
    </>}
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" className="min-h-12" onClick={() => navigate("/mobile/chat")}><Users className="mr-1.5 h-4 w-4" />Chat rooms</Button>
      <Button variant="outline" className="min-h-12" onClick={() => navigate("/mobile/share")}><Share2 className="mr-1.5 h-4 w-4" />Invite a friend</Button>
    </div>
    <p className="px-2 text-xs text-muted-foreground">For finding new players, arranging activities and managing social invitations, use the desktop Social hub.</p>
  </MobilePageShell>;
}
