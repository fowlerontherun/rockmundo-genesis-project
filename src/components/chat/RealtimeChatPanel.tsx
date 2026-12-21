import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { subscribeChatRoomRefresh } from "@/components/chat/chatRoomRefresh";
import { CHAT_FULL_REFRESH_MS, mergeChatTail } from "@/components/chat/chatHistoryTail";
import { stableChatHistory, useChatFollowBottom } from "@/components/chat/chatHistory";
import { CHAT_IDENTITY_TTL, getChatIdentity, pruneChatIdentities, type ChatIdentity } from "@/components/chat/chatIdentityCache";
import { chatErrorMessage } from "@/components/chat/chatErrorMessage";
import { ChatRecruitmentCards, useChatRecruitmentPreviews } from "@/components/chat/ChatRecruitmentShare";
import { ChatAchievementCards, useChatAchievementPreviews } from "@/components/chat/ChatAchievementShare";
import { ChatFestivalCards, ChatShareMenu } from "@/components/chat/ChatFestivalShare";
import { ChatGigCards, useChatGigPreviews } from "@/components/chat/ChatGigShare";
import { ChatReleaseCards, useChatReleasePreviews } from "@/components/chat/ChatReleaseShare";
import { ChatMentionSuggestions, displayChatMentions } from "@/components/chat/ChatMentionSuggestions";
import { ChatReactions, useChatReactions } from "@/components/chat/ChatReactions";
import { Reply, X } from "lucide-react";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Link } from "react-router-dom";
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
  reply_to_id?: string | null;
}

interface Message extends SupabaseMessage {
  displayName: string;
  avatarUrl?: string | null;
}

interface RealtimeChatPanelProps {
  channelKey?: string;
  className?: string;
  title?: string;
  onConnectionStatusChange?: (connected: boolean) => void;
  onParticipantCountChange?: (count: number) => void;
}

const ScopedRealtimeChatPanel: React.FC<RealtimeChatPanelProps> = ({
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
  const recruitmentPreviews = useChatRecruitmentPreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const achievementPreviews = useChatAchievementPreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const gigPreviews = useChatGigPreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const releasePreviews = useChatReleasePreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const reactionState = useChatReactions(messages, profileId);
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState<Message | null>(null);
  const selectedReply = reply?.channel === channelKey ? reply : null;
  useEffect(() => { setReply(null); setMessage(''); }, [channelKey, profileId]);
  const [isConnected, setIsConnected] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const identityCacheRef = useRef<{scope:string;entries:Map<string,ChatIdentity>}>({scope:"",entries:new Map()});
  const requestIdRef = useRef(0);
  const historyRef=useRef<{scope:string;fullAt:number;rows:SupabaseMessage[]}|null>(null);
  const lastMessageAt = messages[messages.length - 1]?.created_at ?? null;
  const showStarterPrompts = isConnected && shouldOfferWorldChatStarters(channelKey, lastMessageAt);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  const fetchMessages = useCallback(async (incremental=false) => {
    if (!profileId || !userId) return;
    const requestId=++requestIdRef.current;
    const scope=JSON.stringify([userId,profileId]);
    if(identityCacheRef.current.scope!==scope)identityCacheRef.current={scope,entries:new Map()};
    const cache=identityCacheRef.current.entries;
    pruneChatIdentities(cache);

    const historyScope=JSON.stringify([userId,profileId,channelKey]);
    const prior=historyRef.current;
    const cursor=incremental && prior?.scope===historyScope && Date.now()-prior.fullAt<CHAT_FULL_REFRESH_MS ? prior.rows[prior.rows.length-1]?.created_at : undefined;
    if(!cursor)historyRef.current=null;
    try {
      let query=(supabase as any)
        .from('global_chat')
        .select(`
          id,
          user_id,
          profile_id,
          channel,
          message,
          created_at,
          reply_to_id
        `)
        .eq('channel', channelKey)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(100);
      if(cursor)query=query.gte("created_at",cursor);
      const {data: messageData,error: messageError}=await query;

      if (messageError) throw messageError;

      const tail = ((messageData || []) as SupabaseMessage[]).slice().reverse();
      if(requestId!==requestIdRef.current)return;
      const typedMessageData=cursor && prior ? mergeChatTail(prior.rows,tail,100) : tail;
      historyRef.current={scope:historyScope,fullAt:cursor&&prior?prior.fullAt:Date.now(),rows:typedMessageData};

      if(requestId!==requestIdRef.current)return;
      const expires=Date.now()+CHAT_IDENTITY_TTL;
      const profileIds=Array.from(new Set(typedMessageData.map(row=>row.profile_id).filter((id):id is string=>!!id))).filter(id=>!getChatIdentity(cache,"p:"+id));
      const userIds=Array.from(new Set(typedMessageData.filter(row=>!row.profile_id).map(row=>row.user_id))).filter(id=>!getChatIdentity(cache,"u:"+id));
      if(profileIds.length){
        const {data,error}=await supabase.from("profiles").select("id,display_name,username,avatar_url").in("id",profileIds);
        if(requestId!==requestIdRef.current)return;
        if(!error)for(const p of data??[])cache.set("p:"+p.id,{name:p.display_name?.trim()||p.username?.trim()||"Player",avatar:p.avatar_url??null,expires});
      }
      if(userIds.length){
        const {data,error}=await supabase.from("profiles").select("user_id,display_name,username").in("user_id",userIds);
        if(requestId!==requestIdRef.current)return;
        if(!error)for(const p of data??[])if(p.user_id)cache.set("u:"+p.user_id,{name:p.display_name?.trim()||p.username?.trim()||"Player",avatar:null,expires});
      }
      if(requestId!==requestIdRef.current)return;
      const hydratedMessages:Message[]=typedMessageData.map(row=>{
        const identity=getChatIdentity(cache,row.profile_id?"p:"+row.profile_id:"u:"+row.user_id);
        return {...row,displayName:identity?.name??"Player",avatarUrl:identity?.avatar??null};
      });
      setMessages(previous=>stableChatHistory(previous,hydratedMessages));
    } catch (error) {
      if(requestId!==requestIdRef.current)return;
      console.error('Error fetching messages:', error);
      toast.error('Failed to load messages');
    }
  }, [profileId, channelKey, userId]);

  useEffect(() => {
    const refreshSafety = (event: Event) => {
      if ((event as CustomEvent<{profileId:string}>).detail?.profileId !== profileId) return;
      historyRef.current=null;
      identityCacheRef.current.entries.clear();
      setMessages([]);
      setReply(null);
      void fetchMessages();
    };
    window.addEventListener("rockmundo:chat-safety-changed", refreshSafety);
    return () => window.removeEventListener("rockmundo:chat-safety-changed", refreshSafety);
  }, [profileId, fetchMessages]);

  const sendMessage = useCallback(async () => {
    if (!userId || !message.trim()) return;

    try {
      const { error } = await supabase
        .from('global_chat')
        .insert({
          user_id: userId,
          profile_id: profileId,
          channel: channelKey,
          message: message.trim(),
          reply_to_id: selectedReply?.id ?? null
        } as any);

      if (error) throw error;
      
      setMessage('');
      setReply(null);
      await fetchMessages();
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error(chatErrorMessage(error, 'Failed to send message. Try again.'));
    }
  }, [channelKey, fetchMessages, message, profileId, userId, selectedReply]);

  useEffect(() => {
    historyRef.current=null;
    setMessages([]);
    if(profileId && userId)void fetchMessages();
    return ()=>{requestIdRef.current++;};
  }, [profileId, channelKey, userId, fetchMessages]);

  useChatFollowBottom(scrollAreaRef,JSON.stringify([channelKey,profileId]),messages[messages.length-1]?.id);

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

    const unsubscribeRefresh=subscribeChatRoomRefresh(profileId,channelKey,incremental=>{void fetchMessages(incremental);});
    return () => {
      unsubscribeRefresh();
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
      <Card className={cn("flex h-full min-w-0 flex-col overflow-hidden", uiV2Class && "rm-ui-v2 rm-game-panel rounded-md", className)}>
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
    <Card className={cn("flex h-full min-w-0 flex-col overflow-hidden", uiV2Class && "rm-ui-v2 rm-game-panel rounded-md", className)}>
      <CardHeader className={uiV2Class ? "space-y-1 border-b p-2" : "space-y-1 p-3 sm:p-4"}>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold break-words">{title}</CardTitle>
          {renderHeaderMeta()}
        </div>
      </CardHeader>
      <CardContent className={uiV2Class ? "flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2" : "flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4"}>
        <ScrollArea
          ref={scrollAreaRef}
          className="min-h-0 flex-1 rounded-md border border-border/50 bg-muted/20 p-2"
        >
          <div className="space-y-2">
            {messages.map((msg, index) => {
              const date = new Date(msg.created_at);
              const previous = messages[index - 1];
              const newDay = !previous || date.toDateString() !== new Date(previous.created_at).toDateString();
              const grouped = !newDay && previous && (previous.profile_id ?? previous.user_id) === (msg.profile_id ?? msg.user_id) && date.getTime() - new Date(previous.created_at).getTime() < 120000;
              return (
                <div key={msg.id} id={`dashboard-message-${msg.id}`}>
                  {newDay && <div className="my-3 flex items-center gap-2 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><time dateTime={msg.created_at}>{date.toLocaleDateString()}</time><span className="h-px flex-1 bg-border" /></div>}
                  <div className="flex gap-2 rounded-md px-2 py-1 hover:bg-muted/50">
                    {grouped ? <div className="w-8 shrink-0" /> : <Avatar className="h-8 w-8 shrink-0"><AvatarImage src={msg.avatarUrl ?? undefined} alt="" /><AvatarFallback>{msg.displayName.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>}
                    <div className="min-w-0 flex-1">
                      {!grouped && <div className="flex flex-wrap items-baseline gap-2">
                        {msg.profile_id ? <Link to={`/players/${msg.profile_id}`} className="break-words text-xs font-semibold text-primary hover:underline">{msg.displayName}</Link> : <span className="text-xs font-semibold">{msg.displayName}</span>}
                        <time dateTime={msg.created_at} className="text-[10px] text-muted-foreground">{date.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})}</time>
                      </div>}
                      {msg.reply_to_id && (() => {
                        const parent = messages.find(m => m.id === msg.reply_to_id);
                        return parent ? <button type="button" className="mb-1 block max-w-full truncate border-l-2 border-primary pl-2 text-left text-xs text-muted-foreground" onClick={() => document.getElementById(`dashboard-message-${parent.id}`)?.scrollIntoView({ block: "center" })}>{parent.displayName}: {displayChatMentions(parent.message)}</button> : <p className="text-xs text-muted-foreground">Reply to an earlier message</p>;
                      })()}
                      <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{displayChatMentions(msg.message)}</div>
                      <ChatReleaseCards text={msg.message} releases={releasePreviews.data ?? []} />
                      <ChatGigCards text={msg.message} gigs={gigPreviews.data ?? []} />
                      <ChatFestivalCards text={msg.message} />
                      <ChatAchievementCards text={msg.message} senderProfileId={msg.profile_id} achievements={achievementPreviews.data ?? []} />
                      <ChatRecruitmentCards text={msg.message} adverts={recruitmentPreviews.data ?? []} />
                      <div className="flex items-center gap-2"><ChatReactions messageId={msg.id} state={reactionState} /><button type="button" aria-label="Reply to message" className="rounded p-1 text-muted-foreground hover:text-foreground" onClick={() => setReply(msg)}><Reply className="h-4 w-4" /></button></div>
                    </div>
                  </div>
                </div>
              );
            })}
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
        {selectedReply && <div className="flex items-center gap-2 border-t px-2 py-2 text-xs"><div className="min-w-0 flex-1 truncate">Replying to {selectedReply.displayName}: {displayChatMentions(selectedReply.message)}</div><button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}><X className="h-4 w-4" /></button></div>}
        <ChatShareMenu key={JSON.stringify([channelKey, profileId])} draft={message} onChange={setMessage} profileId={profileId} />
      <ChatMentionSuggestions key={JSON.stringify([channelKey, profileId])} draft={message} messages={messages.filter(msg => msg.channel === channelKey)} profileId={profileId} onChange={setMessage} />
        <div className="flex items-center gap-2">
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type a message..."
            className="min-w-0 flex-1"
            maxLength={500}
            aria-label="Chat message"
          />
          <Button onClick={sendMessage} disabled={!message.trim()} className="shrink-0">
            Send
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export const RealtimeChatPanel: React.FC<RealtimeChatPanelProps> = props => {
  const {profileId}=useActiveProfile();
  const {user}=useAuth();
  return <ScopedRealtimeChatPanel key={JSON.stringify([user?.id,profileId,props.channelKey??"world"])} {...props}/>;
};
export default RealtimeChatPanel;