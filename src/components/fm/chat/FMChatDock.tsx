import { ChatNotificationSettings, useChatNotificationPreferences } from "@/components/chat/ChatNotificationSettings";
import { shouldNotifyChatMessage, type NotificationMode, type NotificationRoom } from "@/components/chat/chatNotificationPreferences";
import { ChatChannelDirectory, useChatChannelShortcuts } from "@/components/chat/ChatChannelDirectory";
import { visibleChannelShortcuts } from "@/components/chat/chatChannelPreferences";
import { CityChatChannel } from "@/components/chat/CityChatChannel";
import { Disc3, MapPin } from "lucide-react";
import { FestivalChatChannel } from "@/components/chat/FestivalChatChannel";
import { Tent } from "lucide-react";
import { NightclubChatChannel } from "@/components/chat/NightclubChatChannel";
import type { ChatCommandDestination } from "@/components/chat/chatCommands";
import { ChatRecentConversations } from "@/components/chat/ChatRecentConversations";
import { ChatOnlinePlayers, useChatPresenceHeartbeat, useVisibleChatPresence, visiblePresenceSummary } from "@/components/chat/ChatOnlinePlayers";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLocation } from "react-router-dom";
import {
  MessageSquare,
  ChevronUp,
  ChevronDown,
  X,
  Maximize2,
  Minimize2,
  Loader2,
  Globe,
  HelpCircle,
  UserPlus,
  Users,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useChatDock } from "./ChatDockContext";
import { ChatRoomView } from "./ChatRoomView";
import { ChatAppearanceSettings, useChatAppearance } from "./ChatAppearanceSettings";
import { CHAT_CHANNEL_COLOR } from "@/components/chat/chatAppearance";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import type { PrimaryBandRecord } from "@/hooks/usePrimaryBand";
import { useTranslation } from "@/hooks/useTranslation";
import { translateFMLabel } from "@/i18n/fm";
import { fmChatText } from "@/i18n/fmChat";
import { useFriendships } from "@/features/relationships/hooks/useFriendships";
import { DirectMessageThread } from "@/features/social-hub/components/DirectMessageThread";
import { useUnreadDirectMessageCount } from "@/hooks/useDirectMessages";

const HIDDEN_PATHS = ["/auth", "/onboarding", "/create-character"];

type RoomId = "world" | "help" | "recruit" | "band" | "city" | "nightclub" | "festival" | "friends";

export function FMChatDock({ primaryBand }: { primaryBand?: PrimaryBandRecord | null }) {
  const { pathname } = useLocation();
  const { profileId: myProfileId, userId: authUserId } = useActiveProfile();
  useChatPresenceHeartbeat(myProfileId);
  const { appearance, updateAppearance } = useChatAppearance(authUserId, myProfileId);
  const [showOnline, setShowOnline] = useState(false);
  const { language } = useTranslation();
  const { open, setOpen, threads, openThread, closeThread, reset } = useChatDock();
  const visiblePresence = useVisibleChatPresence(myProfileId, open && !HIDDEN_PATHS.some(p => pathname === p || pathname.startsWith(p + "/")));
  const presenceSummary = visiblePresence.isError || !visiblePresence.data ? null : visiblePresenceSummary(visiblePresence.data);
  const { friendships, loading } = useFriendships(myProfileId);
  const { data: unreadDirectMessages = 0 } = useUnreadDirectMessageCount(myProfileId);
  const [activeRoom, setActiveRoom] = useState<RoomId>("world");
  const [expanded, setExpanded] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const activeThread = threads.find((thread) => thread.profileId === activeThreadId);
  const previousThreads = useRef(threads);
  useEffect(() => {
    const previous = previousThreads.current;
    previousThreads.current = threads;
    // Opening a conversation promotes it to the end of the dock's thread list.
    if (threads.length && (threads.length >= previous.length || threads.some(t => !previous.some(p => p.profileId === t.profileId)))) {
      setActiveThreadId(threads[threads.length - 1].profileId);
      setShowOnline(false);
    } else {
      setActiveThreadId(id => threads.some(t => t.profileId === id) ? id : null);
    }
  }, [threads]);
  const viewingRoom = showOnline || activeThread ? null : activeRoom;
  const notificationPrefs = useChatNotificationPreferences(authUserId, myProfileId);
  const notificationMode = notificationPrefs.preferences.world;
  const [showChatSettings, setShowChatSettings] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const channelPrefs = useChatChannelShortcuts(authUserId, myProfileId);
  useEffect(() => setShowChannels(false), [authUserId, myProfileId]);
  const [unreadWorld, setUnreadWorld] = useState(0);
  const [unreadRooms, setUnreadRooms] = useState<Record<"help" | "recruit" | "band", number>>({ help: 0, recruit: 0, band: 0 });
  const [worldActivity, setWorldActivity] = useState(false);
  const seenWorldIds = useRef(new Set<string>());
  const worldReady = useRef(false);
  const openRef = useRef(open);
  const activeRoomRef = useRef(viewingRoom);
  const modeRef = useRef(notificationMode);
  const notificationPrefsRef = useRef(notificationPrefs.preferences);
  const profileRef = useRef(myProfileId);
  openRef.current = open;
  activeRoomRef.current = viewingRoom;
  modeRef.current = notificationMode;
  notificationPrefsRef.current = notificationPrefs.preferences;
  profileRef.current = myProfileId;

  const previousProfileId = useRef<string | null>(null);

  useEffect(() => {
    if (previousProfileId.current && previousProfileId.current !== myProfileId) {
      reset();
      setActiveRoom("world");
      setUnreadWorld(0);
      setWorldActivity(false);
      setShowChatSettings(false);
      setShowOnline(false);
      setActiveThreadId(null);
      setExpanded(false);
    }
    previousProfileId.current = myProfileId;
  }, [myProfileId, reset]);

  const updateNotificationMode = (room: NotificationRoom, mode: NotificationMode) => {
    if (notificationPrefs.preferences[room] === mode) return;
    notificationPrefs.setMode(room, mode);
    if (room === "world") {
      setUnreadWorld(0);
      setWorldActivity(false);
    } else {
      setUnreadRooms(current => ({ ...current, [room]: 0 }));
    }
  };

  useEffect(() => {
    if (open && viewingRoom === "world") {
      setUnreadWorld(0);
      setWorldActivity(false);
    }
  }, [open, viewingRoom]);

  // Keep the dock subscribed while minimised. Poll as a fallback for dropped
  // realtime events (including reconnects and missed events during startup).
  useEffect(() => {
    if (!myProfileId) return;
    let disposed = false;
    let currentUserId: string | undefined;
    let newestTimestamp: string | null = null;
    let newestScannedId: string | null = null;
    let checking = false;
    const pending: Array<{ id: string; profile_id?: string | null; user_id?: string; message?: string; created_at: string }> = [];
    worldReady.current = false;
    seenWorldIds.current.clear();

    const handleMessage = (row: { id: string; profile_id?: string | null; user_id?: string; message?: string; created_at: string }) => {
      if (disposed || seenWorldIds.current.has(row.id)) return;
      if (!worldReady.current) {
        pending.push(row);
        return;
      }
      seenWorldIds.current.add(row.id);
      if (seenWorldIds.current.size > 300) {
        seenWorldIds.current = new Set(Array.from(seenWorldIds.current).slice(-150));
      }
      if (row.profile_id === profileRef.current || row.user_id === currentUserId) return;
      if (!shouldNotifyChatMessage(modeRef.current, row.message, myProfileId)) return;
      if (openRef.current && activeRoomRef.current === "world") return;
      setUnreadWorld((count) => count + 1);
      setWorldActivity(true);
      if (modeRef.current === "auto" && !openRef.current) {
        setActiveRoom("world");
        setActiveThreadId(null);
        setShowOnline(false);
        setOpen(true);
      }
    };

    const checkMissedMessages = async () => {
      if (disposed || !worldReady.current || checking || !newestTimestamp || document.visibilityState !== "visible" || navigator.onLine === false) return;
      checking = true;
      try {
        // Hold the lower bound stable while walking all pages. One 100-row page
        // can permanently hide later messages that share an identical timestamp.
        const lowerBound = newestTimestamp;
        let lastTimestamp = newestTimestamp;
        let lastId = newestScannedId;
        for (let offset = 0; offset < 100_000; offset += 500) {
          const { data, error } = await supabase.from("global_chat")
            .select("id, profile_id, user_id, message, created_at")
            .eq("channel", "world")
            .gte("created_at", lowerBound)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + 499);
          if (error) throw error;
          for (const row of data ?? []) {
            // High-water cursor prevents re-counting old messages when a whole
            // burst shares one timestamp and the recent-ID cache has rotated.
            if (lastTimestamp && row.created_at < lastTimestamp) continue;
            if (lastTimestamp && row.created_at === lastTimestamp && lastId && row.id <= lastId) continue;
            handleMessage(row);
            lastTimestamp = row.created_at;
            lastId = row.id;
          }
          if (!data || data.length < 500) break;
        }
        newestTimestamp = lastTimestamp;
        newestScannedId = lastId;
      } catch (error) {
        console.warn("World Chat notification sync failed", error);
      } finally {
        checking = false;
      }
    };

    const channel = supabase.channel(`world-chat-dock-${myProfileId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "global_chat", filter: "channel=eq.world",
      }, (payload) => handleMessage(payload.new as { id: string; profile_id?: string | null; user_id?: string; message?: string; created_at: string }))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void checkMissedMessages();
      });

    void (async () => {
      const [auth, latest] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("global_chat").select("id, created_at").eq("channel", "world")
          .order("created_at", { ascending: false }).limit(1),
      ]);
      if (disposed) return;
      currentUserId = auth.data.user?.id;
      if (latest.error) {
        console.warn("World Chat notification initialisation failed", latest.error);
        return;
      }
      const initial = latest.data?.[0];
      if (initial) {
        newestTimestamp = initial.created_at;
        newestScannedId = initial.id;
        seenWorldIds.current.add(initial.id);
      } else {
        newestTimestamp = new Date().toISOString();
      }
      worldReady.current = true;
      for (const row of pending.splice(0)) handleMessage(row);
      void checkMissedMessages();
    })();
    const timer = window.setInterval(() => void checkMissedMessages(), 8000);
    const onVisible = () => { if (document.visibilityState === "visible") void checkMissedMessages(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      worldReady.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [myProfileId, setOpen]);

  const bandId = primaryBand?.band_id ?? null;
  const bandName = primaryBand?.bands?.name ?? translateFMLabel(language, "Band");
  const navigateChat = (destination: ChatCommandDestination): boolean => {
    if (destination === "band" && !bandId) return false;
    setActiveThreadId(null);
    if (destination === "online") { setShowOnline(true); return true; }
    setShowOnline(false);
    setActiveRoom(destination);
    return true;
  };

  useEffect(() => {
    setUnreadRooms({ help: 0, recruit: 0, band: 0 });
  }, [myProfileId, bandId]);

  useEffect(() => {
    if (open && (viewingRoom === "help" || viewingRoom === "recruit" || viewingRoom === "band")) {
      setUnreadRooms((current) => current[viewingRoom] ? { ...current, [viewingRoom]: 0 } : current);
    }
  }, [open, viewingRoom]);

  useEffect(() => {
    if (!myProfileId) return;
    const channels = ["help", "recruit", ...(bandId ? [`band:${bandId}`] : [])];
    const handle = (row: { profile_id?: string | null; user_id?: string; channel?: string; message?: string }) => {
      if (row.profile_id === myProfileId || (!row.profile_id && row.user_id === authUserId)) return;
      const room = row.channel === "help" ? "help" : row.channel === "recruit" ? "recruit" : row.channel === `band:${bandId}` ? "band" : null;
      if (!room || (openRef.current && activeRoomRef.current === room)) return;
      if (!shouldNotifyChatMessage(notificationPrefsRef.current[room], row.message, myProfileId)) return;
      setUnreadRooms((current) => ({ ...current, [room]: current[room] + 1 }));
    };
    let disposed = false;
    const lastScanned = new Map<string, string>();
    const seenRoomIds = new Set<string>();
    let checking = false;
    const processRow = (row: { id: string; profile_id?: string | null; user_id?: string; channel?: string; message?: string; created_at: string }) => {
      if (disposed || seenRoomIds.has(row.id)) return;
      seenRoomIds.add(row.id);
      handle(row);
    };
    const reconcile = async () => {
      if (disposed || checking || document.visibilityState !== "visible" || navigator.onLine === false) return;
      checking = true;
      try {
        for (const channelKey of channels) {
          if (disposed) break;
          const from = lastScanned.get(channelKey);
          if (!from) {
            const { data, error } = await supabase.from("global_chat")
              .select("id, created_at").eq("channel", channelKey)
              .order("created_at", { ascending: false }).limit(1);
            if (error) throw error;
            if (data?.[0]) {
              lastScanned.set(channelKey, data[0].created_at);
              seenRoomIds.add(data[0].id);
            } else {
              lastScanned.set(channelKey, new Date().toISOString());
            }
            continue;
          }
          let latest = from;
          for (let offset = 0; offset < 100_000; offset += 500) {
            const { data, error } = await supabase.from("global_chat")
              .select("id, profile_id, user_id, channel, message, created_at")
              .eq("channel", channelKey).gte("created_at", from)
              .order("created_at", { ascending: true })
              .order("id", { ascending: true }).range(offset, offset + 499);
            if (error) throw error;
            for (const row of data ?? []) {
              processRow(row);
              if (row.created_at > latest) latest = row.created_at;
            }
            if (!data || data.length < 500) break;
          }
          lastScanned.set(channelKey, latest);
        }
      } catch (error) {
        console.warn("Chat room unread reconciliation failed", error);
      } finally {
        checking = false;
      }
    };
    const subscriptions = channels.map((channelKey) => supabase
      .channel(`chat-dock-unread-${myProfileId}-${channelKey}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "global_chat", filter: `channel=eq.${channelKey}` },
        (payload) => processRow(payload.new as { id: string; profile_id?: string | null; user_id?: string; channel?: string; message?: string; created_at: string }))
      .subscribe((status) => { if (status === "SUBSCRIBED") void reconcile(); }));
    void reconcile();
    const timer = window.setInterval(() => void reconcile(), 15000);
    const onVisible = () => { if (document.visibilityState === "visible") void reconcile(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      subscriptions.forEach((subscription) => { void supabase.removeChannel(subscription); });
    };
  }, [authUserId, bandId, myProfileId]);

  const rooms = useMemo(
    () => [
      { id: "world" as RoomId, label: translateFMLabel(language, "World"), icon: Globe },
      { id: "help" as RoomId, label: fmChatText(language, "help"), icon: HelpCircle },
      { id: "recruit" as RoomId, label: fmChatText(language, "recruit"), icon: UserPlus },
      { id: "city" as RoomId, label: "City", icon: MapPin },
      { id: "nightclub" as RoomId, label: "Club", icon: Disc3 },
      { id: "festival" as RoomId, label: "Festival", icon: Tent },
      { id: "band" as RoomId, label: translateFMLabel(language, "Band"), icon: Users },
      { id: "friends" as RoomId, label: translateFMLabel(language, "Friends"), icon: MessageSquare },
    ],
    [language],
  );

  const visibleRooms = visibleChannelShortcuts(channelPrefs.shortcuts, activeRoom);
  const accepted = useMemo(
    () => friendships.filter((f) => f.friendship.status === "accepted" && f.otherProfile),
    [friendships],
  );

  const totalRoomUnread =
    unreadWorld + unreadRooms.help + unreadRooms.recruit + unreadRooms.band;
  const totalUnread = totalRoomUnread + unreadDirectMessages;

  if (!myProfileId) return null;
  if (HIDDEN_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;

  return (
    <div className="fixed bottom-0 left-3 z-40 max-w-[calc(100vw-1.5rem)] pointer-events-none">
      <div className={cn("pointer-events-auto border border-fm-border border-b-0 rounded-t-xl shadow-2xl flex flex-col overflow-hidden", open && appearance.translucent ? "bg-fm-panel/90 backdrop-blur-md" : "bg-fm-panel")} style={{ width: `min(${open ? expanded ? 760 : appearance.width : 300}px, calc(100vw - 1.5rem))` }}>
        <div className="flex items-center bg-fm-panel-2 border-b border-fm-border">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="h-12 flex flex-1 min-w-0 items-center justify-between px-3 hover:bg-fm-panel-2/80"
        >
          <span className="flex items-center gap-2 text-sm tracking-tight text-fm-fg font-semibold">
            <MessageSquare className="h-3.5 w-3.5 text-fm-accent" />
            {fmChatText(language, "chat")}
            {totalUnread > 0 && (
              <span
                className="rounded-full bg-fm-accent px-1.5 text-[10px] text-fm-panel"
                aria-label={`${totalUnread} unread chat messages`}
              >
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            )}
            <span className="max-w-[9rem] truncate text-fm-fg-muted">
              ({activeThread?.displayName ?? (activeRoom === "friends" ? accepted.length : rooms.find((r) => r.id === activeRoom)?.label)})
            </span>
          </span>
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
        {open && <button type="button" aria-label={expanded ? "Restore chat size" : "Expand chat"} aria-pressed={expanded} onClick={() => setExpanded(v => !v)} className="flex h-12 w-11 shrink-0 items-center justify-center text-fm-fg-muted hover:text-fm-fg focus-visible:ring-2 focus-visible:ring-inset">
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>}
        </div>
        {open && (
          <div className="min-h-0 flex flex-col" style={{ height: expanded ? "min(700px, 78dvh)" : `min(${appearance.height}px, 65dvh)` }}>
            <div className="flex items-center justify-between border-b border-fm-border px-2 py-1">
              <button type="button" aria-pressed={showOnline} onClick={()=>{setActiveThreadId(null);setShowOnline(v=>!v);}} className="flex items-center gap-1 text-xs text-fm-fg-muted"><Users className="h-3 w-3"/> {showOnline?"Back to chat":"Online players"}{!showOnline && presenceSummary && <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-500" aria-label={`${presenceSummary.label} visible online players`}>{presenceSummary.label}</span>}</button>
              <button type="button" aria-expanded={showChannels} onClick={() => {setShowChatSettings(false);setShowChannels(v => !v);}} className="rounded px-2 py-2 text-xs text-fm-fg-muted hover:text-fm-fg">Channels</button>
              <button type="button" onClick={() => {setShowChannels(false);setShowChatSettings((value) => !value);}}
                className="flex items-center gap-1 text-[10px] text-fm-fg-muted hover:text-fm-fg"
                aria-label="Chat settings" aria-expanded={showChatSettings}>
                <Settings2 className="h-3 w-3" /> Settings
              </button>
            </div>
            {showChannels && <ChatChannelDirectory key={JSON.stringify([authUserId, myProfileId])} rooms={rooms} shortcuts={channelPrefs.shortcuts} onToggle={channelPrefs.toggle} onReset={channelPrefs.reset} hasBand={!!bandId} onClose={() => setShowChannels(false)} onOpen={id => {setShowChannels(false);setActiveRoom(id);setActiveThreadId(null);setShowOnline(false);}} />}
            {showChatSettings && (
              <div className="max-h-[55%] shrink-0 overflow-y-auto border-b border-fm-border bg-fm-panel px-3 py-3 text-xs">
                <ChatNotificationSettings value={notificationPrefs.preferences} onChange={updateNotificationMode} />
                <div className="mt-3 border-t border-fm-border pt-3"><ChatAppearanceSettings value={appearance} onChange={updateAppearance} /></div>
              </div>
            )}
            <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-fm-border bg-fm-panel-2/60 px-2">
              {rooms.filter(room => visibleRooms.includes(room.id)).map((room) => {
                const Icon = room.icon;
                const isActive = viewingRoom === room.id;
                const roomUnread =
                  room.id === "world"
                    ? unreadWorld
                    : room.id === "friends"
                      ? unreadDirectMessages
                      : room.id === "help"
                        ? unreadRooms.help
                        : room.id === "recruit"
                          ? unreadRooms.recruit
                          : room.id === "band" ? unreadRooms.band : 0;
                return (
                  <button
                    key={room.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setActiveRoom(room.id);
                      setShowOnline(false);
                      setActiveThreadId(null);
                      if (room.id === "world") {
                        setUnreadWorld(0);
                        setWorldActivity(false);
                      } else if (room.id === "help" || room.id === "recruit" || room.id === "band") {
                        setUnreadRooms((current) =>
                          current[room.id] ? { ...current, [room.id]: 0 } : current,
                        );
                      }
                    }}
                    className={cn(
                      "flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2 py-3 text-xs font-medium text-fm-fg-muted hover:text-fm-fg hover:bg-fm-panel",
                      isActive && "border-fm-accent bg-fm-panel text-fm-accent",
                    )}
                  >
                    <Icon className={cn("h-3.5 w-3.5", appearance.channelColors && CHAT_CHANNEL_COLOR[room.id])} />
                    {roomUnread > 0 && (
                      <span className="rounded-full bg-fm-accent px-1 text-[9px] text-fm-panel">
                        {roomUnread > 99 ? "99+" : roomUnread}
                      </span>
                    )}
                    {room.label}
                    {room.id === "friends" && presenceSummary && presenceSummary.friends > 0 && <span className="text-[10px] text-emerald-500" aria-label={`${presenceSummary.capped ? "At least " : ""}${presenceSummary.friends} recently online friends`}>· {presenceSummary.friends}{presenceSummary.capped ? "+" : ""}</span>}
                  </button>
                );
              })}
            </div>

            {threads.length > 0 && <div className="flex min-w-0 shrink-0 gap-1 border-b border-fm-border px-2 py-1" aria-label="Open private conversations">
              {threads.map(thread => <div key={thread.profileId} className={cn("flex min-w-0 flex-1 items-center rounded-md border border-fm-border", activeThreadId === thread.profileId && "border-fm-accent bg-fm-panel-2")}>
                <button type="button" aria-pressed={activeThreadId === thread.profileId} onClick={() => {setActiveThreadId(thread.profileId);setShowOnline(false);}} title={thread.displayName} className="min-w-0 flex-1 truncate px-2 py-2 text-left text-xs text-fm-fg">{thread.displayName}</button>
                <button type="button" aria-label={`Close conversation with ${thread.displayName}`} onClick={() => closeThread(thread.profileId)} className="shrink-0 p-2 text-fm-fg-muted hover:text-fm-fg"><X className="h-3.5 w-3.5" /></button>
              </div>)}
            </div>}
            {activeThread && !showOnline && <div key={myProfileId + ":" + activeThread.profileId} className="flex-1 min-h-0 overflow-hidden">
              <DirectMessageThread myProfileId={myProfileId} otherProfileId={activeThread.profileId} otherDisplayName={activeThread.displayName} compact appearance={appearance} />
            </div>}
            {showOnline && <ChatOnlinePlayers key={myProfileId} profileId={myProfileId} onMessage={openThread} />}
            {!showOnline && !activeThread && activeRoom === "world" && (
              <ChatRoomView
                onChatNavigate={navigateChat}
                onMessagePlayer={openThread}
                appearance={appearance}
                channelKey="world"
                emptyMessage={fmChatText(language, "worldQuiet")}
                placeholder={fmChatText(language, "worldPlaceholder")}
              />
            )}
            {!showOnline && !activeThread && activeRoom === "help" && (
              <ChatRoomView
                onChatNavigate={navigateChat}
                onMessagePlayer={openThread}
                appearance={appearance}
                channelKey="help"
                emptyMessage={fmChatText(language, "helpEmpty")}
                placeholder={fmChatText(language, "helpPlaceholder")}
              />
            )}
            {!showOnline && !activeThread && activeRoom === "recruit" && (
              <ChatRoomView
                onChatNavigate={navigateChat}
                onMessagePlayer={openThread}
                appearance={appearance}
                channelKey="recruit"
                emptyMessage={fmChatText(language, "recruitEmpty")}
                placeholder={fmChatText(language, "recruitPlaceholder")}
              />
            )}
            {!showOnline && !activeThread && activeRoom === "band" && (
              <ChatRoomView
                onChatNavigate={navigateChat}
                onMessagePlayer={openThread}
                appearance={appearance}
                channelKey={bandId ? `band:${bandId}` : null}
                lockedMessage={bandId ? null : fmChatText(language, "bandLocked")}
                emptyMessage={fmChatText(language, "bandEmpty", { band: bandName })}
                placeholder={fmChatText(language, "bandPlaceholder", { band: bandName })}
              />
            )}
            {!showOnline && !activeThread && activeRoom === "city" && <CityChatChannel />}
            {!showOnline && !activeThread && activeRoom === "nightclub" && <NightclubChatChannel />}
            {!showOnline && !activeThread && activeRoom === "festival" && <FestivalChatChannel />}
            {!showOnline && !activeThread && activeRoom === "friends" && (
              <div className="flex flex-1 min-h-0 flex-col overflow-y-auto">
                <ChatRecentConversations key={myProfileId} profileId={myProfileId} onOpen={openThread} />
                <p className="px-2 py-1 text-xs font-semibold">Friends</p>
                {loading ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-fm-fg-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> {fmChatText(language, "loading")}
                  </div>
                ) : accepted.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-fm-fg-muted px-3 text-center">
                    {fmChatText(language, "addFriends")}
                  </div>
                ) : (
                  <ScrollArea className="flex-1">
                    <div className="py-1">
                      {accepted.map((f) => {
                        const other = f.otherProfile!;
                        const name = other.display_name ?? other.username ?? fmChatText(language, "friend");
                        const isOpen = threads.some((t) => t.profileId === other.id);
                        return (
                          <button
                            key={f.friendship.id}
                            type="button"
                            onClick={() => openThread({ profileId: other.id, displayName: name })}
                            className={cn(
                              "w-full flex items-center gap-2 px-2 py-1.5 text-left hover:bg-fm-panel-2",
                              isOpen && "bg-fm-panel-2",
                            )}
                          >
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={(other as any).avatar_url ?? undefined} />
                              <AvatarFallback className="text-[10px]">
                                {name.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate text-xs text-fm-fg">{name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default FMChatDock;
