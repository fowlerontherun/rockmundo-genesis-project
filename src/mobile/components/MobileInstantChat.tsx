import { ChatChannelDirectory, useChatChannelShortcuts } from "@/components/chat/ChatChannelDirectory";
import { visibleChannelShortcuts } from "@/components/chat/chatChannelPreferences";
import { CityChatChannel } from "@/components/chat/CityChatChannel";
import { Disc3, MapPin } from "lucide-react";
import { FestivalChatChannel } from "@/components/chat/FestivalChatChannel";
import { Tent } from "lucide-react";
import { NightclubChatChannel } from "@/components/chat/NightclubChatChannel";
import type { ChatCommandDestination } from "@/components/chat/chatCommands";
import { uiV2Class } from "@/config/uiV2";
import { ChatRecentConversations } from "@/components/chat/ChatRecentConversations";
import { ChatOnlinePlayers, useChatPresenceHeartbeat, useVisibleChatPresence, visiblePresenceSummary } from "@/components/chat/ChatOnlinePlayers";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Globe, HelpCircle, Loader2, MessageSquare, UserPlus, Users } from "lucide-react";
import { ChatRoomView } from "@/components/fm/chat/ChatRoomView";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { useFriendships } from "@/features/relationships/hooks/useFriendships";
import { useUnreadDirectMessageCount } from "@/hooks/useDirectMessages";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmptyState } from "./EmptyState";

type RoomId = "world" | "help" | "recruit" | "band" | "city" | "nightclub" | "festival" | "friends";

const rooms = [
  { id: "world" as RoomId, label: "World", icon: Globe },
  { id: "help" as RoomId, label: "Help", icon: HelpCircle },
  { id: "recruit" as RoomId, label: "Recruit", icon: UserPlus },
  { id: "city" as RoomId, label: "City", icon: MapPin },
  { id: "nightclub" as RoomId, label: "Club", icon: Disc3 },
  { id: "festival" as RoomId, label: "Festival", icon: Tent },
  { id: "band" as RoomId, label: "Band", icon: Users },
  { id: "friends" as RoomId, label: "Friends", icon: MessageSquare },
];

export function MobileInstantChat() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { profileId, userId } = useActiveProfile();
  const channelPrefs = useChatChannelShortcuts(userId, profileId);
  const [showChannels, setShowChannels] = useState(false);
  useEffect(() => setShowChannels(false), [userId, profileId]);
  useChatPresenceHeartbeat(profileId);
  const visiblePresence = useVisibleChatPresence(profileId);
  const presenceSummary = visiblePresence.isError || !visiblePresence.data ? null : visiblePresenceSummary(visiblePresence.data);
  const [showOnline,setShowOnline] = useState(false);
  useEffect(()=>setShowOnline(false),[profileId]);
  const { friendships, loading } = useFriendships(profileId);
  const { data: primaryBand } = usePrimaryBand();
  const { data: unreadDirectMessages = 0 } = useUnreadDirectMessageCount(profileId);
  const [activeRoom, setActiveRoom] = useState<RoomId>("world");
  const band = primaryBand as { band_id?: string | null; bands?: { name?: string | null } | null } | null;
  const bandId = band?.band_id ?? null;
  const bandName = band?.bands?.name ?? "Band";
  const navigateChat = (destination: ChatCommandDestination): boolean => {
    if (destination === "band" && !bandId) return false;
    if (destination === "online") { setShowOnline(true); return true; }
    setShowOnline(false);
    setActiveRoom(destination);
    setParams(current => { const next = new URLSearchParams(current); next.set("room", destination); return next; }, { replace: true });
    return true;
  };

  const requestedRoom = params.get("room");
  useEffect(() => {
    setActiveRoom(rooms.find((room) => room.id === requestedRoom)?.id ?? "world");
  }, [profileId, requestedRoom]);

  const accepted = useMemo(
    () => friendships.filter((f) => f.friendship.status === "accepted" && f.otherProfile),
    [friendships],
  );

  const visibleRooms = visibleChannelShortcuts(channelPrefs.shortcuts, activeRoom);
  const selectedRoom = rooms.find((room) => room.id === activeRoom)!;
  const RoomIcon = selectedRoom.icon;

  return (
    <div className={uiV2Class ? "rm-mobile-conversation rm-game-panel flex min-w-0 min-h-[260px] flex-col overflow-x-hidden overflow-y-auto rounded-lg border bg-card" : "flex h-[max(320px,calc(100dvh-13rem))] min-h-0 flex-col overflow-x-hidden overflow-y-auto rounded-xl border border-fm-border bg-fm-panel shadow-sm"}>
      <div role="group" aria-label="Chat rooms" className={cn(
        "grid shrink-0 gap-1 border-b border-fm-border bg-fm-panel-2/60 p-1.5",
        visibleRooms.length === 2 ? "grid-cols-2" :
        visibleRooms.length === 3 || visibleRooms.length === 6 ? "grid-cols-3" :
        visibleRooms.length === 5 ? "grid-cols-5" : "grid-cols-4",
      )}>
        {rooms.filter(room => visibleRooms.includes(room.id)).map((room) => {
          const Icon = room.icon;
          const active = activeRoom === room.id;
          return (
            <button
              key={room.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setShowOnline(false);
                setActiveRoom(room.id);
                setParams((current) => { const next = new URLSearchParams(current); next.set("room", room.id); return next; }, { replace: true });
              }}
              className={cn(
                "rm-tap relative flex min-h-12 min-w-0 [overflow-wrap:anywhere] flex-col items-center justify-center gap-1 rounded-lg px-1 text-[10px] font-medium text-fm-fg-muted",
                active && "bg-fm-panel text-fm-accent ring-1 ring-inset ring-fm-accent",
              )}
            >
              <Icon className="h-4 w-4" />
              {room.label}
              {room.id === "friends" && presenceSummary && presenceSummary.friends > 0 && <span className="text-emerald-500 text-[9px]" aria-label={`${presenceSummary.capped ? "At least " : ""}${presenceSummary.friends} recently online friends`}>{presenceSummary.friends}{presenceSummary.capped ? "+" : ""} online</span>}
              {room.id === "friends" && unreadDirectMessages > 0 && <span aria-label={`${unreadDirectMessages} unread direct messages`} className="absolute right-0 top-0 rounded-full bg-fm-accent px-1 text-[9px] text-fm-panel">{unreadDirectMessages > 99 ? "99+" : unreadDirectMessages}</span>}
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center justify-end border-b px-2 py-1"><button type="button" aria-expanded={showChannels} onClick={() => setShowChannels(v => !v)} className="min-h-11 rounded border px-3 text-xs font-medium">Channels</button></div>
      {showChannels && <ChatChannelDirectory key={JSON.stringify([userId, profileId])} rooms={rooms} shortcuts={channelPrefs.shortcuts} onToggle={channelPrefs.toggle} onReset={channelPrefs.reset} hasBand={!!bandId} onClose={() => setShowChannels(false)} onOpen={id => { setShowChannels(false); setShowOnline(false); setActiveRoom(id); setParams(current => { const next = new URLSearchParams(current); next.set("room", id); return next; }, { replace: true }); }} />}
      <div className={uiV2Class ? "flex flex-wrap shrink-0 min-w-0 items-center gap-2 border-b px-2 py-1 text-sm font-semibold [overflow-wrap:anywhere]" : "flex shrink-0 items-center gap-2 border-b border-fm-border px-3 py-2 text-sm font-semibold text-fm-fg"}><RoomIcon className="h-4 w-4 text-fm-accent" />{showOnline ? "Online players" : activeRoom === "band" ? bandName : selectedRoom.label}<button type="button" aria-pressed={showOnline} onClick={()=>setShowOnline(v=>!v)} className="ml-auto min-h-11 rounded border px-2 text-xs font-medium">{showOnline?"Back to chat":`Online players${presenceSummary ? ` (${presenceSummary.label})` : ""}`}</button></div>
      <div className="flex min-h-[12rem] flex-1 flex-col">
        {showOnline && profileId && <ChatOnlinePlayers key={profileId} profileId={profileId} onMessage={p=>navigate(`/mobile/conversation/${p.profileId}`)} />}
        {!showOnline && activeRoom === "world" && (
          <ChatRoomView
            onChatNavigate={navigateChat}
            onMessagePlayer={p=>navigate(`/mobile/conversation/${p.profileId}`)}
            channelKey="world"
            emptyMessage="World Chat is quiet — start the conversation."
            placeholder="Message World Chat…"
          />
        )}
        {!showOnline && activeRoom === "help" && (
          <ChatRoomView
            onChatNavigate={navigateChat}
            onMessagePlayer={p=>navigate(`/mobile/conversation/${p.profileId}`)}
            channelKey="help"
            emptyMessage="Ask anything — players and staff answer here."
            placeholder="Ask for help…"
          />
        )}
        {!showOnline && activeRoom === "recruit" && (
          <ChatRoomView
            onChatNavigate={navigateChat}
            onMessagePlayer={p=>navigate(`/mobile/conversation/${p.profileId}`)}
            channelKey="recruit"
            emptyMessage="Post what you play and which band you're looking for."
            placeholder="Looking for a band / member…"
          />
        )}
        {!showOnline && activeRoom === "band" && (
          <ChatRoomView
            onChatNavigate={navigateChat}
            onMessagePlayer={p=>navigate(`/mobile/conversation/${p.profileId}`)}
            channelKey={bandId ? `band:${bandId}` : null}
            lockedMessage={bandId ? null : "Join or form a band to unlock band chat."}
            emptyMessage={`No messages in ${bandName} yet.`}
            placeholder={`Message ${bandName}…`}
          />
        )}
        {!showOnline && activeRoom === "city" && <CityChatChannel />}
        {!showOnline && activeRoom === "nightclub" && <NightclubChatChannel />}
        {!showOnline && activeRoom === "festival" && <FestivalChatChannel />}
        {!showOnline && activeRoom === "friends" && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
            {profileId && <ChatRecentConversations key={profileId} profileId={profileId} onOpen={p=>navigate(`/mobile/conversation/${p.profileId}`)} />}
            <p className="px-2 py-1 text-xs font-semibold">Friends</p>
            {loading ? (
              <div className="flex flex-1 items-center justify-center text-xs text-fm-fg-muted">
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : accepted.length === 0 ? (
              <EmptyState title="No friends yet" message="Add friends from Social to start chatting." />
            ) : (
              <div className="space-y-1">
                {accepted.map((f) => {
                  const other = f.otherProfile!;
                  const name = other.display_name ?? other.username ?? "Friend";
                  return (
                    <button
                      key={f.friendship.id}
                      type="button"
                      onClick={() => navigate(`/mobile/conversation/${other.id}`)}
                      className="rm-tap flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-fm-fg hover:bg-fm-panel-2"
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={(other as { avatar_url?: string | null }).avatar_url ?? undefined} />
                        <AvatarFallback className="text-[10px]">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                      <MessageSquare className="h-4 w-4 text-fm-fg-muted" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default MobileInstantChat;
