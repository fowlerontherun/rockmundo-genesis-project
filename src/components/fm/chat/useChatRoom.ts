import { subscribeChatRoomRefresh, type ChatConnectionStatus } from "@/components/chat/chatRoomRefresh";
import { CHAT_FULL_REFRESH_MS } from "@/components/chat/chatHistoryTail";
import { CHAT_HISTORY_PAGE_SIZE, CHAT_HISTORY_MAX, nextChatHistoryLimit, resolveChatHistoryWindow } from "@/components/chat/chatHistoryWindow";
import { stableChatHistory } from "@/components/chat/chatHistory";
import { CHAT_IDENTITY_TTL, getChatIdentity, pruneChatIdentities, type ChatIdentity } from "@/components/chat/chatIdentityCache";
import { chatErrorMessage } from "@/components/chat/chatErrorMessage";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth-context";
import { useActiveProfile } from "@/hooks/useActiveProfile";

export interface ChatRoomMessage {
  id: string;
  user_id: string;
  profile_id: string | null;
  channel: string;
  message: string;
  created_at: string;
  displayName: string;
  avatarUrl?: string | null;
  reply_to_id?: string | null;
}

const MESSAGE_LIMIT = CHAT_HISTORY_PAGE_SIZE;

/**
 * Realtime room chat backed by public.global_chat.
 * Channel keys: "world" | "help" | "recruit" | `band:${bandId}`.
 */
export function useChatRoom(channelKey: string | null) {
  const { user } = useAuth();
  const { profileId } = useActiveProfile();
  const userId = user?.id ?? null;
  const viewScope=JSON.stringify([userId,profileId,channelKey]);
  const [snapshot,setSnapshot]=useState<{scope:string;rows:ChatRoomMessage[]}>({scope:"",rows:[]});
  const messages=snapshot.scope===viewScope?snapshot.rows:[];
  const setMessages=useCallback((next:ChatRoomMessage[]|((previous:ChatRoomMessage[])=>ChatRoomMessage[]))=>{
    setSnapshot(previous=>({scope:viewScope,rows:typeof next==="function"?next(previous.scope===viewScope?previous.rows:[]):next}));
  },[viewScope]);
  const [loading, setLoading] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<ChatConnectionStatus>("connecting");
  const [sending, setSending] = useState(false);
  const sendInFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const identityCacheRef = useRef<{scope:string; entries:Map<string,ChatIdentity>}>({scope:"",entries:new Map()});
  const requestIdRef = useRef(0);
  const historyRef=useRef<{scope:string;fullAt:number;rows:ChatRoomMessage[];limit:number;hasOlder:boolean}|null>(null);
  const requestedLimit = useRef(MESSAGE_LIMIT);
  const expandingRef = useRef(false);
  const [historyWindow, setHistoryWindow] = useState({ limit: MESSAGE_LIMIT, hasOlder: false });
  const [loadingOlder, setLoadingOlder] = useState(false);

  const fetchMessages = useCallback(async (incremental=false) => {
    const requestId = ++requestIdRef.current;
    const scope=JSON.stringify([userId,profileId]);
    if(identityCacheRef.current.scope!==scope)identityCacheRef.current={scope,entries:new Map()};
    const cache=identityCacheRef.current.entries;
    pruneChatIdentities(cache);
    if (!channelKey || !profileId || !userId) {
      if (requestId === requestIdRef.current) {
        setMessages([]);
        setError(null);
        setLoading(false);
      }
      return;
    }

    const historyScope=JSON.stringify([userId,profileId,channelKey]);
    const prior=historyRef.current;
    const limit = requestedLimit.current;
    const cursor=incremental && prior?.scope===historyScope && prior.limit===limit && Date.now()-prior.fullAt<CHAT_FULL_REFRESH_MS ? prior.rows[prior.rows.length-1]?.created_at : undefined;
    if(!cursor && prior) prior.fullAt = 0;
    try {
      let query=(supabase as any)
        .from("global_chat")
        .select("id, user_id, profile_id, channel, message, created_at, reply_to_id")
        .eq("channel", channelKey)
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .limit(limit + 1);
      if(cursor)query=query.gte("created_at",cursor);
      const {data,error}=await query;

      if (error) throw error;

      if(requestId!==requestIdRef.current)return;
      const { rows, hasOlder } = resolveChatHistoryWindow((data ?? []) as ChatRoomMessage[], limit, cursor && prior ? prior : undefined);
      if (requestId !== requestIdRef.current) return;
      const expires=Date.now()+CHAT_IDENTITY_TTL;
      const profileIds=Array.from(new Set<string>(rows.map(row=>row.profile_id).filter((id):id is string=>typeof id==="string"))).filter(id=>!getChatIdentity(cache,"p:"+id));
      for(let offset=0;offset<profileIds.length;offset+=80){
        const {data,error}=await supabase.from("profiles").select("id,display_name,username,avatar_url").in("id",profileIds.slice(offset,offset+80));
        if(requestId!==requestIdRef.current)return;
        if(!error)for(const p of data??[])cache.set("p:"+p.id,{name:p.display_name?.trim()||p.username?.trim()||"Player",avatar:p.avatar_url??null,expires});
      }
      if(requestId!==requestIdRef.current)return;
      historyRef.current={scope:historyScope,fullAt:cursor&&prior?prior.fullAt:Date.now(),rows,limit,hasOlder};
      setHistoryWindow({limit,hasOlder});
      setMessages(previous=>stableChatHistory(previous,rows.map(row=>{
        // Account-only history cannot identify which character spoke.
        const identity = row.profile_id ? getChatIdentity(cache, "p:" + row.profile_id) : undefined;
        return {...row,displayName:identity?.name??"Player",avatarUrl:identity?.avatar??null} as ChatRoomMessage;
      })));
      setError(null);
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      console.error("Failed to load room messages", loadError);
      if (expandingRef.current) requestedLimit.current = prior?.scope === historyScope ? prior.limit : MESSAGE_LIMIT;
      setError("Chat messages could not be loaded.");
    } finally {
      if (requestId === requestIdRef.current) {
        expandingRef.current = false;
        setLoadingOlder(false);
        setLoading(false);
      }
    }
  }, [channelKey, profileId, userId, setMessages]);

  const loadOlder = useCallback(() => {
    const current = historyRef.current;
    if (!current || current.scope !== viewScope || !current.hasOlder || expandingRef.current || current.limit >= CHAT_HISTORY_MAX || error) return;
    expandingRef.current = true;
    requestedLimit.current = nextChatHistoryLimit(current.limit);
    setLoadingOlder(true);
    void fetchMessages();
  }, [viewScope, error, fetchMessages]);

  useEffect(() => {
    const refreshSafety = (event: Event) => {
      if ((event as CustomEvent<{profileId:string}>).detail?.profileId !== profileId) return;
      historyRef.current=null;
      requestedLimit.current=MESSAGE_LIMIT;
      expandingRef.current=false;
      setLoadingOlder(false);
      setHistoryWindow({limit:MESSAGE_LIMIT,hasOlder:false});
      identityCacheRef.current.entries.clear();
      setMessages([]);
      void fetchMessages();
    };
    window.addEventListener("rockmundo:chat-safety-changed", refreshSafety);
    return () => window.removeEventListener("rockmundo:chat-safety-changed", refreshSafety);
  }, [profileId, fetchMessages, setMessages]);

  useEffect(() => {
    historyRef.current=null;
    requestedLimit.current=MESSAGE_LIMIT;
    expandingRef.current=false;
    setLoadingOlder(false);
    setHistoryWindow({limit:MESSAGE_LIMIT,hasOlder:false});
    setMessages([]);
    setLoading(true);
    setError(null);
    void fetchMessages();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchMessages, setMessages]);

  useEffect(() => {
    setConnectionStatus("connecting");
    if (!profileId || !userId || !channelKey) return;
    return subscribeChatRoomRefresh(profileId,channelKey,incremental=>{void fetchMessages(incremental);},setConnectionStatus);
  }, [profileId,userId,channelKey,fetchMessages]);

  const sendMessage = useCallback(
    async (text: string, replyToId?: string | null, messageId = crypto.randomUUID()) => {
      const body = text.trim();
      if (!body || !channelKey || !userId || !profileId || sendInFlight.current) return false;
      if (body.length > 500) {
        toast.error("Messages cannot exceed 500 characters. Shorten your message and try again.");
        return false;
      }

      sendInFlight.current = true;
      setSending(true);
      try {
        const { error } = await supabase.from("global_chat").insert({
          id: messageId,
          user_id: userId,
          profile_id: profileId,
          channel: channelKey,
          message: body,
          reply_to_id: replyToId ?? null,
        } as any);

        if (error) throw error;
        // Sending succeeded independently of reloading the room history.
        void fetchMessages();
        return true;
      } catch (error) {
        // A response can be lost after the insert commits. Reconcile using the
        // same client-generated ID and exact sender/channel before reporting failure.
        try {
          let lookup = (supabase as any).from("global_chat")
            .select("id").eq("id", messageId).eq("profile_id", profileId)
            .eq("user_id", userId).eq("channel", channelKey).eq("message", body);
          lookup = replyToId ? lookup.eq("reply_to_id", replyToId) : lookup.is("reply_to_id", null);
          const { data, error: lookupError } = await lookup.maybeSingle();
          if (!lookupError && data?.id === messageId) {
            void fetchMessages();
            return true;
          }
        } catch { /* Preserve the original error and retry ID. */ }
        console.error("Failed to send message", error);
        toast.error(chatErrorMessage(error, "Message could not be sent. Try again."));
        return false;
      } finally {
        sendInFlight.current = false;
        setSending(false);
      }
    },
    [channelKey, fetchMessages, profileId, userId],
  );

  return {
    messages,
    connectionStatus,
    loading,
    sending,
    error,
    sendMessage,
    refetch: fetchMessages,
    loadOlder,
    loadingOlder,
    historyLimit: historyWindow.limit,
    hasOlder: historyWindow.hasOlder,
    historyLimitReached: historyWindow.limit >= CHAT_HISTORY_MAX,
    canPost: Boolean(userId && profileId && channelKey),
  };
}
