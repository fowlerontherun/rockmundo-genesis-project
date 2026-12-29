import { ChatComposerEmoji } from "@/components/chat/ChatComposerEmoji";
import { ChatMessageActions } from "@/components/chat/ChatMessageActions";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useVisibleChatPresence } from "@/components/chat/ChatOnlinePlayers";
import { privateConversationPresence } from "@/components/chat/chatConversationPresence";
import { ChatPlayerSafety } from "@/components/chat/ChatPlayerSafety";
import { chatErrorMessage } from "@/components/chat/chatErrorMessage";
import { ChatReactions, useChatReactions } from "@/components/chat/ChatReactions";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Phone, SendHorizontal, X, Check, CheckCheck } from "lucide-react";
import { format, isSameDay, isToday, isYesterday } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useDirectMessages, type DirectMessageRow } from "@/hooks/useDirectMessages";
import { ReportSocialTargetDialog } from "@/features/social-safety/components/ReportSocialTargetDialog";
import { DirectVoiceChat } from "./DirectVoiceChat";
import { cn } from "@/lib/utils";
import { DEFAULT_CHAT_APPEARANCE, CHAT_TEXT_CLASS, type ChatAppearance } from "@/components/chat/chatAppearance";

interface Props {
  myProfileId: string;
  otherProfileId: string;
  otherDisplayName: string;
  compact?: boolean;
  appearance?: Readonly<ChatAppearance>;
}

export function DirectMessageThread(props: Props) {
  const { userId, profileId } = useActiveProfile();
  return <ScopedDirectMessageThread key={JSON.stringify([userId, profileId, props.myProfileId, props.otherProfileId])} {...props} />;
}

function ScopedDirectMessageThread({
  myProfileId,
  otherProfileId,
  otherDisplayName,
  compact = false,
  appearance = DEFAULT_CHAT_APPEARANCE,
}: Props) {
  const dense = appearance.density === "compact";
  const textClass = CHAT_TEXT_CLASS[appearance.fontSize];
  const { channelId, conversationId, otherAvatarUrl, isGroupConversation, messages, isLoading, sendMessage, markRead, hasOlderMessages, loadOlderMessages, isLoadingOlderMessages, isError, retry, error } = useDirectMessages(
    myProfileId,
    otherProfileId,
  );
  const { userId, profileId: activeProfileId } = useActiveProfile();
  const isCurrentCharacter = !!userId && activeProfileId === myProfileId;
  const canShowPresence = isCurrentCharacter && !!conversationId && !isGroupConversation && !isLoading && !isError;
  const presence = useVisibleChatPresence(myProfileId, canShowPresence);
  const reactionState = useChatReactions(messages.filter(m => isGroupConversation ? !!conversationId && m.conversation_id === conversationId : m.recipient_profile_id && (m.sender_profile_id === myProfileId || m.recipient_profile_id === myProfileId)), myProfileId, "direct_message_reactions", isGroupConversation ? conversationId : null);
  const [draft, setDraft] = useState("");
  const [actionMessageId, setActionMessageId] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  const presenceLabel = privateConversationPresence({ rows: presence.data, viewerId: myProfileId, activeProfileId, targetId: otherProfileId, group: isGroupConversation, ready: online && canShowPresence && presence.isSuccess && presence.fetchStatus === "idle" && !presence.isPlaceholderData });
  const sendInFlight = useRef(false);
  const [awaitingSend, setAwaitingSend] = useState(false);
  useEffect(() => {
    const refresh = () => setOnline(navigator.onLine !== false);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => { window.removeEventListener("online", refresh); window.removeEventListener("offline", refresh); };
  }, []);
  const [reply, setReply] = useState<DirectMessageRow | null>(null);
  const selectedReply = reply && conversationId && reply.conversation_id === conversationId ? reply : null;
  const [voiceOpen, setVoiceOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setDraft(""); setVoiceOpen(false); setReply(null); }, [myProfileId, otherProfileId]);

  const scope = JSON.stringify([myProfileId, otherProfileId]);
  const [unreadBoundary, setUnreadBoundary] = useState<{scope:string;id:string|null} | null>(null);
  const firstUnread = messages.find(m => m.sender_profile_id !== myProfileId && (isGroupConversation ? m.unread_for_viewer === true : m.recipient_profile_id === myProfileId && !m.read_at))?.id ?? null;
  const unreadId = unreadBoundary?.scope === scope ? unreadBoundary.id : firstUnread;
  const initialScrollScope = useRef<string | null>(null);
  const unreadRef = useRef<HTMLDivElement>(null);
  const olderAnchor = useRef<{ id: string; offset: number } | null>(null);
  const olderInFlight = useRef(false);
  const handleLoadOlder = async () => {
    if (olderInFlight.current || isLoadingOlderMessages || isError || !isCurrentCharacter) return;
    const viewport = scrollRef.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]");
    if (viewport) {
      const top = viewport.getBoundingClientRect().top;
      const row = Array.from(viewport.querySelectorAll<HTMLElement>("[data-dm-message-id]")).find(el => el.getBoundingClientRect().bottom > top);
      if (row?.dataset.dmMessageId) olderAnchor.current = { id: row.dataset.dmMessageId, offset: row.getBoundingClientRect().top - top };
    }
    olderInFlight.current = true;
    try { await loadOlderMessages(); } catch { /* Query state exposes the history error. */ }
    finally { olderInFlight.current = false; }
  };
  useLayoutEffect(() => {
    if (!olderAnchor.current || isLoadingOlderMessages) return;
    const anchor = olderAnchor.current;
    olderAnchor.current = null;
    if (isError) return;
    const viewport = scrollRef.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]");
    const target = viewport && Array.from(viewport.querySelectorAll<HTMLElement>("[data-dm-message-id]")).find(el => el.dataset.dmMessageId === anchor.id);
    if (viewport && target) viewport.scrollTop += target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - anchor.offset;
  }, [messages, isLoadingOlderMessages, isError]);
  useEffect(() => {
    if (isLoading || isError || !messages.length || unreadBoundary?.scope === scope) return;
    setUnreadBoundary({scope,id:firstUnread});
  }, [scope, isLoading, isError, firstUnread, unreadBoundary?.scope, messages.length]);

  useEffect(() => {
    if (isLoading || isError || !messages.length || olderInFlight.current || isLoadingOlderMessages) return;
    const viewport = scrollRef.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLDivElement | null;
    if (!viewport) return;
    if (initialScrollScope.current !== scope) {
      initialScrollScope.current = scope;
      if (unreadId && unreadRef.current) {
        viewport.scrollTop += unreadRef.current.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
        return;
      }
      viewport.scrollTop = viewport.scrollHeight;
    } else if (viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 160) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [scope, isLoading, isError, unreadId, isLoadingOlderMessages, messages[messages.length - 1]?.id]);

  useEffect(() => {
    const markVisible = () => {
      const el = scrollRef.current;
      if (!isError && !isLoading && messages.length && document.visibilityState === "visible" && el && el.getClientRects().length > 0) markRead.mutate();
    };
    markVisible();
    document.addEventListener("visibilitychange", markVisible);
    return () => document.removeEventListener("visibilitychange", markVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myProfileId, otherProfileId, isError, isLoading, messages[messages.length - 1]?.id]);

  const handleSend = async () => {
    if (!draft.trim() || sendInFlight.current || sendMessage.isPending || isLoading || !online || !isCurrentCharacter) return;
    const body = draft;
    const replyId = selectedReply?.id ?? null;
    sendInFlight.current = true;
    setAwaitingSend(true);
    try {
      await sendMessage.mutateAsync(selectedReply && conversationId ? { body, replyToMessageId: selectedReply.id, conversationId } : body);
      setDraft(current => current === body ? "" : current);
      setReply(current => current?.id === replyId ? null : current);
    } catch { /* Preserve draft and retry identity; existing mutation renders the error. */ }
    finally { sendInFlight.current = false; setAwaitingSend(false); }
  };

  return (
    <Card className={cn("flex h-full flex-col", compact && "min-h-0 rounded-none border-0 shadow-none")}>
      <CardHeader
        className={cn(
          "flex flex-row items-center justify-between space-y-0 pb-3",
          compact && "shrink-0 px-2 py-2",
        )}
      >
        <CardTitle className={compact ? "text-xs" : "text-base"}>
          <span className="flex items-center gap-2">{appearance.avatars && <Avatar className="h-8 w-8 shrink-0"><AvatarImage src={otherAvatarUrl ?? undefined}/><AvatarFallback>{otherDisplayName.slice(0,2).toUpperCase()}</AvatarFallback></Avatar>}<span className="min-w-0"><span className="block truncate">{otherDisplayName}</span><span className="block text-[10px] font-normal text-muted-foreground">{isGroupConversation ? "Group conversation" : "Private conversation"}</span>{presenceLabel && <span className="flex items-center gap-1 text-[10px] font-normal text-emerald-600 dark:text-emerald-400"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true"/>{presenceLabel}</span>}</span></span>
        </CardTitle>
        <Button
          variant={voiceOpen ? "destructive" : "outline"}
          size={compact ? "icon" : "sm"}
          className={compact ? "h-7 w-7 shrink-0" : undefined}
          onClick={() => setVoiceOpen((v) => !v)}
          disabled={!channelId}
          aria-label={voiceOpen ? "Close voice chat" : "Start voice chat"}
        >
          {voiceOpen ? (
            <X className={cn("h-4 w-4", !compact && "mr-1")} />
          ) : (
            <Phone className={cn("h-4 w-4", !compact && "mr-1")} />
          )}
          {!compact && (voiceOpen ? "Close voice" : "Voice call")}
        </Button>
      </CardHeader>
      {voiceOpen && channelId && (
        <div className={compact ? "px-2 pb-2" : "px-4 pb-3"}>
          <DirectVoiceChat channelId={channelId} />
        </div>
      )}
      <CardContent
        className={cn(
          "flex-1 overflow-hidden",
          compact && "flex min-h-0 flex-col px-2 pb-2",
        )}
      >
        <span className="sr-only" role="status">{sendMessage.isSuccess ? "Message sent." : ""}</span>
        {sendMessage.isError && (
          <p className="mb-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {chatErrorMessage(sendMessage.error, "We couldn't send that message. Try again.")}
          </p>
        )}
        {isError && <div role="alert" className="mb-2 text-xs text-destructive">{chatErrorMessage(error, "Could not load this conversation.")} <Button size="sm" variant="outline" onClick={() => void retry()}>Retry</Button></div>}
        <ScrollArea className={compact ? "min-h-0 flex-1" : "h-[360px]"} ref={scrollRef}>
          <div className={cn("pr-3", dense ? "space-y-1" : "space-y-2")}>
            {hasOlderMessages && (
              <div className="flex justify-center">
                <Button variant="outline" size="sm" disabled={isLoadingOlderMessages}
                  onClick={() => void handleLoadOlder()}>
                  {isLoadingOlderMessages ? "Loading earlier messages…" : "Load older messages"}
                </Button>
              </div>
            )}
            {isLoading ? (
              <div className="flex h-32 items-center justify-center text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : isError ? null : messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Start the conversation with {otherDisplayName}.
              </p>
            ) : (
              messages.map((m, index) => {
                const isSelf = m.sender_profile_id === myProfileId;
                const quoted = m.reply_to_message_id ? messages.find(q => q.id === m.reply_to_message_id && q.conversation_id === m.conversation_id) : null;
                const senderName = isSelf ? "You" : m.sender_display_name || (isGroupConversation ? "Participant" : otherDisplayName);
                const senderAvatar = m.sender_avatar_url ?? (!isGroupConversation && !isSelf ? otherAvatarUrl : null);
                const previous = messages[index - 1];
                const date = new Date(m.created_at);
                const newDay = !previous || !isSameDay(date, new Date(previous.created_at));
                const grouped = !newDay && previous.sender_profile_id === m.sender_profile_id && date.getTime() - new Date(previous.created_at).getTime() < 300000;
                return (
                  <div key={m.id} data-dm-message-id={m.id}>
                  {newDay && <div className="my-3 flex items-center gap-2 text-[10px] text-muted-foreground"><span className="h-px flex-1 bg-border"/><time dateTime={m.created_at}>{isToday(date) ? "Today" : isYesterday(date) ? "Yesterday" : format(date,"EEE, d MMM yyyy")}</time><span className="h-px flex-1 bg-border"/></div>}
                  {m.id === unreadId && <div ref={unreadRef} className="my-3 flex items-center gap-2 text-xs font-semibold text-primary" role="separator" aria-label="New messages"><span className="h-px flex-1 bg-primary/50"/>New messages<span className="h-px flex-1 bg-primary/50"/></div>}
                  <div className={cn("flex",isSelf?"justify-end":"justify-start",grouped?"-mt-1":dense?"mt-1":"mt-2")}>
                    {appearance.avatars && !isSelf && <div className="mr-1.5 w-6 shrink-0">{!grouped && <Avatar className="h-6 w-6"><AvatarImage src={senderAvatar ?? undefined}/><AvatarFallback className="text-[9px]">{senderName.slice(0,2).toUpperCase()}</AvatarFallback></Avatar>}</div>}
                    <div
                      className={cn("max-w-[85%] min-w-0 rounded-2xl border shadow-sm", dense ? "px-2 py-1" : "px-3 py-2", textClass, isSelf ? "border-primary/30 bg-primary/10 text-foreground rounded-br-md" : "border-border bg-muted/70 rounded-bl-md", grouped && "shadow-none")}
                    >
                      {isGroupConversation && !grouped && !isSelf && <p className="mb-1 break-words text-xs font-semibold">{senderName}</p>}
                      {m.reply_to_message_id && <div className="mb-1 border-l-2 border-current pl-2 text-xs opacity-80"><span className="block font-semibold">{quoted ? quoted.sender_profile_id === myProfileId ? "You" : quoted.sender_display_name || (otherProfileId.startsWith("group-") ? "Participant" : otherDisplayName) : "Earlier message"}</span><span className="line-clamp-2 break-words">{quoted?.body ?? "Original message not loaded"}</span></div>}
                      <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.body}</p>
                      {(m.recipient_profile_id || (isGroupConversation && conversationId && m.conversation_id === conversationId)) && <ChatReactions messageId={m.id} state={reactionState} />}
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-80">
                        {appearance.timestamps && <time dateTime={m.created_at}>{format(date, "HH:mm")}</time>}
                        {isSelf && (!isGroupConversation && m.recipient_profile_id && m.read_at ? <span className="inline-flex items-center gap-1" aria-label="Read" title="Marked read by recipient"><CheckCheck className="h-3 w-3" aria-hidden="true"/>Read</span> : <span className="inline-flex items-center gap-1" aria-label="Sent" title="Saved to conversation"><Check className="h-3 w-3" aria-hidden="true"/>Sent</span>)}
                      </div>
                      <ChatMessageActions sender={senderName} body={m.body} open={actionMessageId === m.id} onToggle={() => setActionMessageId(current => current === m.id ? null : m.id)} onReply={conversationId && m.conversation_id === conversationId && !sendMessage.isPending && !awaitingSend ? () => {setReply(m);setActionMessageId(null);composerRef.current?.focus();} : undefined}>
                        {!isSelf && <>
                          <ChatPlayerSafety targetProfileId={m.sender_profile_id} displayName={senderName}/>
                          <ReportSocialTargetDialog
                            reportedProfileId={m.sender_profile_id}
                            targetType="direct_message"
                            targetId={m.id}
                            triggerLabel="Report message"
                            context={{ surface: "direct_message_thread" }}
                          />
                        </>}
                      </ChatMessageActions>
                    </div>
                  </div>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
      </CardContent>
      <CardFooter className={cn("flex flex-col gap-2", compact && "shrink-0 px-2 pb-2")}>
        {selectedReply && <div className="flex w-full items-center gap-2 rounded border p-2 text-xs"><div className="min-w-0 flex-1"><span className="font-semibold">Replying to {selectedReply.sender_profile_id === myProfileId ? "your message" : selectedReply.sender_display_name || (isGroupConversation ? "participant" : otherDisplayName)}</span><p className="truncate">{selectedReply.body}</p></div><button type="button" aria-label="Cancel reply" disabled={sendMessage.isPending} onClick={()=>setReply(null)}><X className="h-4 w-4"/></button></div>}
        {!online && <p role="status" className="w-full text-xs text-muted-foreground">Offline · your draft is kept until you reconnect.</p>}
        {awaitingSend && <p role="status" className="w-full text-xs text-muted-foreground">Sending message…</p>}
        <div className="w-full"><ChatComposerEmoji draft={draft} onChange={setDraft} inputRef={composerRef} limit={2000} disabled={awaitingSend || sendMessage.isPending || !isCurrentCharacter} /></div>
        <Textarea
          ref={composerRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message ${otherDisplayName}`}
          aria-label={`Message ${otherDisplayName}`}
          maxLength={2000}
          disabled={awaitingSend || sendMessage.isPending || !isCurrentCharacter}
          className={compact ? "min-h-[44px] max-h-[64px] resize-none" : "min-h-[72px]"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void handleSend(); }
          }}
        />
        <div className="flex w-full justify-between text-xs text-muted-foreground">
          <span className={compact ? "sr-only" : undefined}>
            Enter to send · Shift+Enter for a new line · {draft.trim().length}/2,000
          </span>
          <Button onClick={() => void handleSend()} disabled={awaitingSend || sendMessage.isPending || isLoading || !online || !isCurrentCharacter || !draft.trim()} size="sm" aria-label={`Send message to ${otherDisplayName}`}>
            {sendMessage.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <SendHorizontal className="mr-1 h-4 w-4" /> {sendMessage.isPending ? "Sending…" : "Send"}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
