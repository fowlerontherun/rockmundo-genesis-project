import { ChatArtistPreview } from "./ChatArtistPreview";
import { useState, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AtSign, Check, ChevronDown, Clock, MessageSquare, Music, User, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePlayerConnection } from "@/hooks/usePlayerConnections";
import { useSocialPermission } from "@/hooks/useSocialSafety";
import { useFriendships } from "@/features/relationships/hooks/useFriendships";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { supabase } from "@/integrations/supabase/client";
import { canShowBandInvite } from "@/services/bandInviteEligibility";
import { sendBandInvitation, friendlyBandInvitationError } from "@/services/bandInvitations";
import { BAND_PERFORMANCE_ROLES, DEFAULT_BAND_PERFORMANCE_ROLE } from "@/data/bandPerformanceRoles";
import { cn } from "@/lib/utils";

export type ChatPlayerTarget = { profileId: string; displayName: string; avatarUrl?: string | null };
type Props = {
  player: ChatPlayerTarget;
  children: ReactNode;
  className?: string;
  showChevron?: boolean;
  onMessage?: (player: ChatPlayerTarget) => void;
  onMention?: () => void;
};

export function ChatPlayerMenu({ player, children, className, showChevron = true, onMessage, onMention }: Props) {
  const [open, setOpen] = useState(false);
  const { profileId, userId } = useActiveProfile();
  if (!profileId || profileId === player.profileId) return <span className={className}>{children}</span>;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <button type="button" aria-label={`Actions for ${player.displayName}`} className={cn("inline-flex min-w-0 items-center gap-1 rounded text-left hover:underline focus-visible:ring-2 focus-visible:ring-primary", className)}>
        {children}{showChevron && <ChevronDown className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />}
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-72 max-w-[calc(100vw-1.5rem)] max-h-[70dvh] overflow-y-auto p-3">
      {open && <PlayerActions key={JSON.stringify([userId, profileId, player.profileId])} player={player} viewer={profileId} close={() => setOpen(false)} onMessage={onMessage} onMention={onMention} />}
    </PopoverContent>
  </Popover>;
}

function PlayerActions({ player, viewer, close, onMessage, onMention }: {
  player: ChatPlayerTarget; viewer: string; close: () => void;
  onMessage?: Props["onMessage"]; onMention?: Props["onMention"];
}) {
  const connection = usePlayerConnection(player.profileId);
  const permission = useSocialPermission(player.profileId);
  const friendships = useFriendships(viewer);
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);
  const state = connection.data;
  const allowed = !connection.isError && !permission.isError && !connection.isLoading && !permission.isLoading && !!permission.data && !!state && !["self", "blocked_by_viewer", "viewer_blocked", "unavailable"].includes(state);
  const incoming = friendships.friendships.find(f => f.otherProfile?.id === player.profileId && f.friendship.status === "pending" && !f.isRequester);
  const accept = async () => {
    if (!allowed || state !== "incoming_pending" || !incoming || acting.current) return;
    acting.current = true;
    setBusy(true);
    try { await friendships.acceptRequest(incoming.friendship.id); void connection.refetch(); }
    catch { /* Existing friendship hook reports the error. */ }
    finally { acting.current = false; setBusy(false); }
  };
  const actionClass = "w-full justify-start gap-2";
  return <div className="space-y-2">
    <div className="flex items-center gap-3 border-b pb-3">
      <Avatar className="h-10 w-10 shrink-0"><AvatarImage src={player.avatarUrl ?? undefined} alt="" /><AvatarFallback>{player.displayName.slice(0,2).toUpperCase()}</AvatarFallback></Avatar>
      <div className="min-w-0"><p className="break-words font-semibold">{player.displayName}</p><p className="text-xs text-muted-foreground">Player actions</p></div>
    </div>
    {connection.isError || permission.isError ? <div role="alert" className="text-xs">Player permissions unavailable. <Button size="sm" variant="outline" onClick={() => {void connection.refetch(); void permission.refetch();}}>Retry</Button></div>
      : connection.isLoading || permission.isLoading ? <p role="status" className="text-xs text-muted-foreground">Checking player permissions…</p>
      : !allowed ? <p className="text-xs text-muted-foreground">Interactions are unavailable for this player.</p>
      : <>
        {permission.data?.can_view_profile && !permission.isFetching && !connection.isFetching && <ChatArtistPreview viewer={viewer} target={player.profileId} onNavigate={close} />}
        {permission.data?.can_view_profile && <Button asChild variant="ghost" size="sm" className={actionClass}><Link to={`/player/${player.profileId}`} onClick={close}><User className="h-4 w-4" /> View player profile</Link></Button>}
        {state === "friends" && permission.data?.can_message && onMessage && <Button type="button" variant="ghost" size="sm" className={actionClass} onClick={() => {close(); onMessage(player);}}><MessageSquare className="h-4 w-4" /> Private message</Button>}
        {onMention && <Button type="button" variant="ghost" size="sm" className={actionClass} onClick={() => {close(); onMention();}}><AtSign className="h-4 w-4" /> Mention in chat</Button>}
        {state === "not_connected" && permission.data?.can_send_friend_request && <Button type="button" variant="ghost" size="sm" className={actionClass} disabled={connection.send.isPending || connection.send.isSuccess} onClick={() => connection.send.mutate()}><UserPlus className="h-4 w-4" /> Send friend request</Button>}
        {state === "incoming_pending" && <Button type="button" variant="ghost" size="sm" className={actionClass} disabled={!incoming || !!friendships.error || busy} onClick={() => void accept()}><Check className="h-4 w-4" /> Accept friend request</Button>}
        {state === "outgoing_pending" && <p className="flex items-center gap-2 px-3 py-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Friend request sent</p>}
        {state === "friends" && <p className="flex items-center gap-2 px-3 py-1 text-xs text-muted-foreground"><Check className="h-3 w-3" /> Friends</p>}
        {permission.data?.can_invite_to_band && <RecruitmentAction player={player} viewer={viewer} />}
      </>}
  </div>;
}

function RecruitmentAction({ player, viewer }: { player: ChatPlayerTarget; viewer: string }) {
  const { profileId, userId } = useActiveProfile();
  const primaryBand = usePrimaryBand();
  const membership = primaryBand.data;
  const bandId = membership?.band_id;
  const band = useQuery({
    queryKey: ["chat-invite-band", viewer, bandId],
    enabled: !!bandId && profileId === viewer,
    queryFn: async () => {
      const { data, error } = await supabase.from("bands").select("id,name,leader_id,status,is_solo_artist").eq("id", bandId!).single();
      if (error) throw error;
      return data;
    },
  });
  const [expanded, setExpanded] = useState(false);
  const [role, setRole] = useState(DEFAULT_BAND_PERFORMANCE_ROLE);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const inFlight = useRef(false);
  const eligible = profileId === viewer && !primaryBand.isError && !band.isError && !!membership && !!band.data && membership.band_id === band.data.id && canShowBandInvite({
    isLeader: band.data.leader_id === viewer || (!!userId && band.data.leader_id === userId),
    role: membership.role, bandStatus: band.data.status ?? "", isSoloArtist: !!band.data.is_solo_artist,
  });
  if (!eligible) return null;
  const invite = async () => {
    if (!eligible || !bandId || inFlight.current || sent || !BAND_PERFORMANCE_ROLES.includes(role)) return;
    inFlight.current = true;
    setPending(true);
    try {
      await sendBandInvitation({ bandId, targetProfileId: player.profileId, instrumentRole: role });
      setSent(true);
      toast.success("Band invitation sent");
    } catch (error) { toast.error(friendlyBandInvitationError(error)); }
    finally { inFlight.current = false; setPending(false); }
  };
  return <div className="border-t pt-2">
    <Button type="button" variant="ghost" size="sm" className="w-full justify-start gap-2" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}><Music className="h-4 w-4" /> Invite to band</Button>
    {expanded && <div className="space-y-2 px-2 pb-1">
      <p className="text-xs text-muted-foreground">Invite to {band.data?.name ?? "your band"}</p>
      <label className="block text-xs">Performance role
        <select value={role} onChange={e => setRole(e.target.value)} disabled={pending || sent} className="mt-1 w-full rounded border bg-background p-2 text-xs">
          {BAND_PERFORMANCE_ROLES.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <Button type="button" size="sm" disabled={pending || sent} onClick={() => void invite()}>{sent ? "Invitation sent" : pending ? "Sending…" : "Send band invitation"}</Button>
    </div>}
  </div>;
}
