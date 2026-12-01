import React, { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useAuth } from "@/hooks/use-auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { WORLD_CHAT_STARTERS, shouldOfferWorldChatStarters } from "@/features/chat-engagement/conversationStarters";

interface SupabaseMessage {
  id: string;
  user_id: string;
  profile_id: string | null;
  channel: string;
  message: string;
  created_at: string;
}

interface Message extends SupabaseMessage {
  displayName: string;
}

interface ProfileRecord {
  id: string;
  user_id: string;
  display_name: string | null;
  username: string | null;
}

interface RealtimeChatPanelProps {
  channelKey?: string;
  className?: string;
  title?: string;
  onConnectionStatusChange?: (connected: boolean) => void;
  onParticipantCountChange?: (count: number) => void;
}

export const RealtimeChatPanel: React.FC<RealtimeChatPanelProps> = ({
  channelKey = 'world',
  className = '',
  title = 'Chat',
  onConnectionStatusChange,
  onParticipantCountChange
}) => {
  const { profileId } = useActiveProfile();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [messages, setMessages] = useState<Message[]>([]);
  const [message, setMessage] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const profileCacheRef = useRef<Record<string, string>>({});
  const lastMessageAt = messages[messages.length - 1]?.created_at ?? null;
  const showStarterPrompts = isConnected && shouldOfferWorldChatStarters(channelKey, lastMessageAt);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  const fetchMessages = useCallback(async () => {
    if (!profileId) return;

    try {
      const { data: messageData, error: messageError } = await supabase
        .from('global_chat')
        .select(`
          id,
          user_id,
          profile_id,
          channel,
          message,
          created_at
        `)
        .eq('channel', channelKey)
        .order('created_at', { ascending: true })
        .limit(100);

      if (messageError) throw messageError;

      const typedMessageData = (messageData || []) as SupabaseMessage[];

      const profileIds = Array.from(new Set(typedMessageData.map((msg) => msg.profile_id).filter(Boolean))) as string[];
      const missingProfileIds = profileIds.filter((id) => !profileCacheRef.current[id]);
      const missingUserIds = Array.from(new Set(
        typedMessageData.filter((msg) => !msg.profile_id).map((msg) => msg.user_id)
      )).filter((id) => !profileCacheRef.current[id]);

      if (missingProfileIds.length > 0 || missingUserIds.length > 0) {
        let profileData: any[] = [];
        let profileError: any = null;
        if (missingProfileIds.length > 0) {
          const result = await supabase.from('profiles')
            .select('id, user_id, display_name, username').in('id', missingProfileIds);
          profileData = [...profileData, ...(result.data ?? [])];
          profileError = result.error;
        }
        if (!profileError && missingUserIds.length > 0) {
          const result = await supabase.from('profiles')
            .select('id, user_id, display_name, username').in('user_id', missingUserIds);
          profileData = [...profileData, ...(result.data ?? [])];
          profileError = result.error;
        }

        if (profileError) {
          console.error('Error fetching profiles:', profileError);
        }

        const newCacheEntries: Record<string, string> = {};

        const typedProfileData = (profileData || []) as ProfileRecord[];

        typedProfileData.forEach((profile) => {
          if (!profile?.user_id) return;

          const displayName =
            (typeof profile.display_name === 'string' && profile.display_name.trim()) ||
            (typeof profile.username === 'string' && profile.username.trim()) ||
            profile.user_id.slice(0, 8);

          newCacheEntries[profile.id] = displayName;
          if (!newCacheEntries[profile.user_id]) newCacheEntries[profile.user_id] = displayName;
        });

        [...missingProfileIds, ...missingUserIds].forEach((id) => {
          if (!newCacheEntries[id]) {
            newCacheEntries[id] = id.slice(0, 8);
          }
        });

        if (Object.keys(newCacheEntries).length > 0) {
          profileCacheRef.current = {
            ...profileCacheRef.current,
            ...newCacheEntries
          };
        }
      }

      const hydratedMessages: Message[] = typedMessageData.map((msg) => {
        const identityKey = msg.profile_id ?? msg.user_id;
        const cachedDisplayName = profileCacheRef.current[identityKey];
        const displayName = cachedDisplayName || identityKey.slice(0, 8);

        if (!cachedDisplayName) {
          profileCacheRef.current[identityKey] = displayName;
        }

        return {
          ...msg,
          displayName
        };
      });

      setMessages(hydratedMessages);
    } catch (error) {
      console.error('Error fetching messages:', error);
      toast.error('Failed to load messages');
    }
  }, [profileId, channelKey]);

  const sendMessage = useCallback(async () => {
    if (!userId || !message.trim()) return;

    try {
      const { error } = await supabase
        .from('global_chat')
        .insert({
          user_id: userId,
          profile_id: profileId,
          channel: channelKey,
          message: message.trim()
        } as any);

      if (error) throw error;
      
      setMessage('');
      await fetchMessages();
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
    }
  }, [channelKey, fetchMessages, message, profileId, userId]);

  useEffect(() => {
    if (profileId) {
      void fetchMessages();
    }
  }, [profileId, channelKey, fetchMessages]);

  useEffect(() => {
    const viewport = scrollAreaRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    ) as HTMLDivElement | null;

    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (!profileId) {
      setIsConnected(false);
      setParticipantCount(0);
      onConnectionStatusChange?.(false);
      onParticipantCountChange?.(0);
      return;
    }

    let isMounted = true;
    const channelName = `global-chat-${channelKey}`;
    const channel = supabase.channel(channelName, {
      config: {
        presence: { key: profileId }
      }
    });

    const updatePresence = () => {
      if (!isMounted) return;
      const presenceState = channel.presenceState<{ user_id: string }>();
      const participantIds = new Set<string>();

      Object.values(presenceState).forEach((entries) => {
        entries.forEach((entry) => {
          if (entry?.user_id) {
            participantIds.add(entry.user_id);
          }
        });
      });

      const count = participantIds.size;
      setParticipantCount(count);
      onParticipantCountChange?.(count);
    };

    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'global_chat',
          filter: `channel=eq.${channelKey}`
        },
        () => {
          void fetchMessages();
        }
      )
      .on('presence', { event: 'sync' }, updatePresence)
      .on('presence', { event: 'join' }, updatePresence)
      .on('presence', { event: 'leave' }, updatePresence)
      .subscribe((status) => {
        if (!isMounted) return;

        if (status === 'SUBSCRIBED') {
          setIsConnected(true);
          onConnectionStatusChange?.(true);
          void channel
            .track({ user_id: profileId })
            .then(() => {
              if (isMounted) {
                updatePresence();
              }
            })
            .catch((presenceError) => {
              console.error('Error updating presence:', presenceError);
            });
        } else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR' || status === 'CLOSED') {
          setIsConnected(false);
          onConnectionStatusChange?.(false);
        }
      });

    const timer = window.setInterval(() => void fetchMessages(), 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void fetchMessages();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      isMounted = false;
      setIsConnected(false);
      setParticipantCount(0);
      onConnectionStatusChange?.(false);
      onParticipantCountChange?.(0);
      supabase.removeChannel(channel);
    };
  }, [profileId, channelKey, fetchMessages, onConnectionStatusChange, onParticipantCountChange]);

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const renderHeaderMeta = () => (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <div
        className={cn(
          "flex items-center gap-2 rounded-full px-3 py-1",
          isConnected ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
        )}
      >
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            isConnected ? "bg-emerald-500" : "bg-amber-500"
          )}
        />
        {isConnected ? "Connected" : "Connecting"}
      </div>
      <Badge variant="secondary" className="border-border/40 bg-muted/50 text-foreground/70">
        {participantCount} online
      </Badge>
    </div>
  );

  if (!profileId) {
    return (
      <Card className={cn("flex h-full min-w-0 flex-col overflow-hidden", className)}>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 items-center justify-center p-6">
          <p className="text-center text-muted-foreground">
            Please log in to use the chat
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("flex h-full min-w-0 flex-col overflow-hidden", className)}>
      <CardHeader className="space-y-1 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold break-words">{title}</CardTitle>
          {renderHeaderMeta()}
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4">
        <ScrollArea
          ref={scrollAreaRef}
          className="min-h-0 flex-1 rounded-md border border-border/50 bg-muted/20 p-2"
        >
          <div className="space-y-2">
            {messages.map((msg) => (
              <div key={msg.id} className="rounded-md bg-muted/60 p-2">
                <div className="text-xs font-semibold text-muted-foreground">
                  {msg.displayName}
                </div>
                <div className="text-sm text-foreground break-words">{msg.message}</div>
                <div className="text-[10px] text-muted-foreground/80">
                  {new Date(msg.created_at).toLocaleTimeString()}
                </div>
              </div>
            ))}
            {messages.length === 0 && (
              <p className="text-center text-xs text-muted-foreground">
                No messages yet. Start the conversation!
              </p>
            )}
          </div>
        </ScrollArea>
        {showStarterPrompts && (
          <div className="space-y-2 rounded-md border border-border/50 bg-muted/20 p-2">
            <p className="text-xs text-muted-foreground">Start a conversation — choose a draft to edit before sending:</p>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="World Chat conversation starters">
              {WORLD_CHAT_STARTERS.map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-auto min-h-11 max-w-[16rem] shrink-0 whitespace-normal text-left"
                  onClick={() => setMessage(prompt)}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type a message..."
            className="flex-1"
          />
          <Button onClick={sendMessage} disabled={!message.trim()} className="w-full sm:w-auto">
            Send
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default RealtimeChatPanel;