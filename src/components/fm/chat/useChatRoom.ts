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

const MESSAGE_LIMIT = 80;

/**
 * Realtime room chat backed by public.global_chat.
 * Channel keys: "world" | "help" | "recruit" | `band:${bandId}`.
 */
export function useChatRoom(channelKey: string | null) {
  const { user } = useAuth();
  const { profileId } = useActiveProfile();
  const userId = user?.id ?? null;
  const [messages, setMessages] = useState<ChatRoomMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameCacheRef = useRef<Record<string, string>>({});
  const requestIdRef = useRef(0);

  const fetchMessages = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (!channelKey) {
      if (requestId === requestIdRef.current) {
        setMessages([]);
        setError(null);
        setLoading(false);
      }
      return;
    }

    try {
      const { data, error } = await (supabase as any)
        .from("global_chat")
        .select("id, user_id, profile_id, channel, message, created_at, reply_to_id")
        .eq("channel", channelKey)
        .order("created_at", { ascending: false })
        .limit(MESSAGE_LIMIT);

      if (error) throw error;

      const rows = ((data ?? []) as any[]).slice().reverse();
      // Re-fetch names on each refresh: profile renames and character switches must be visible.
      nameCacheRef.current = {};
      const avatars: Record<string, string | null> = {};

      const missingProfileIds = Array.from(
        new Set(
          rows
            .map((row) => row.profile_id as string | null)
            .filter((id): id is string => Boolean(id) && !nameCacheRef.current[id]),
        ),
      );
      const missingUserIds = Array.from(
        new Set(
          rows
            .filter((row) => !row.profile_id)
            .map((row) => row.user_id as string)
            .filter((id) => !nameCacheRef.current[id]),
        ),
      );

      if (missingProfileIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, display_name, username, avatar_url")
          .in("id", missingProfileIds);
        (profiles ?? []).forEach((p: any) => {
          avatars[p.id] = p.avatar_url ?? null;
          nameCacheRef.current[p.id] =
            p.display_name?.trim() || p.username?.trim() || String(p.id).slice(0, 8);
        });
      }

      if (missingUserIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("user_id, display_name, username")
          .in("user_id", missingUserIds);
        (profiles ?? []).forEach((p: any) => {
          if (!p?.user_id) return;
          nameCacheRef.current[p.user_id] =
            p.display_name?.trim() || p.username?.trim() || String(p.user_id).slice(0, 8);
        });
      }

      if (requestId !== requestIdRef.current) return;
      setMessages(
        rows.map((row) => {
          const key = (row.profile_id as string | null) ?? (row.user_id as string);
          return {
            ...row,
            displayName: nameCacheRef.current[key] ?? String(key).slice(0, 8),
            avatarUrl: row.profile_id ? avatars[row.profile_id] ?? null : null,
          } as ChatRoomMessage;
        }),
      );
      setError(null);
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      console.error("Failed to load room messages", loadError);
      setError("Chat messages could not be loaded.");
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [channelKey, profileId, userId]);

  useEffect(() => {
    const refreshSafety = (event: Event) => {
      if ((event as CustomEvent<{profileId:string}>).detail?.profileId !== profileId) return;
      setMessages([]);
      void fetchMessages();
    };
    window.addEventListener("rockmundo:chat-safety-changed", refreshSafety);
    return () => window.removeEventListener("rockmundo:chat-safety-changed", refreshSafety);
  }, [profileId, fetchMessages]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    void fetchMessages();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchMessages]);

  useEffect(() => {
    if (!channelKey) return;

    const channel = supabase
      .channel(`room-chat-${channelKey}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "global_chat",
          filter: `channel=eq.${channelKey}`,
        },
        () => {
          void fetchMessages();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void fetchMessages();
      });

    // Reconcile periodically and whenever the tab becomes visible again so a
    // temporary websocket disconnect cannot leave chat silently stale.
    const timer = window.setInterval(() => void fetchMessages(), 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void fetchMessages();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [channelKey, fetchMessages]);

  const sendMessage = useCallback(
    async (text: string, replyToId?: string | null) => {
      const body = text.trim();
      if (!body || !channelKey || !userId || !profileId) return false;
      if (body.length > 500) {
        toast.error("Messages cannot exceed 500 characters. Shorten your message and try again.");
        return false;
      }

      setSending(true);
      try {
        const { error } = await supabase.from("global_chat").insert({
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
        console.error("Failed to send message", error);
        toast.error(chatErrorMessage(error, "Message could not be sent. Try again."));
        return false;
      } finally {
        setSending(false);
      }
    },
    [channelKey, fetchMessages, profileId, userId],
  );

  return {
    messages,
    loading,
    sending,
    error,
    sendMessage,
    refetch: fetchMessages,
    canPost: Boolean(userId && profileId && channelKey),
  };
}
