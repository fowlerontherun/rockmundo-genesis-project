import { ChatComposerEmoji } from "@/components/chat/ChatComposerEmoji";
import { ChatMessageActions } from "@/components/chat/ChatMessageActions";
import { findLoadedChatMessages } from "@/components/chat/chatHistoryWindow";
import { useChatReadMarker } from "@/components/chat/useChatReadMarker";
import { shouldNotifyChatMessage } from "@/components/chat/chatNotificationPreferences";
import { useChatFollowBottom } from "@/components/chat/chatHistory";
import { ChatPlayerSafety } from "@/components/chat/ChatPlayerSafety";
import { ChatRecruitmentCards, useChatRecruitmentPreviews } from "@/components/chat/ChatRecruitmentShare";
import { ChatAchievementCards, useChatAchievementPreviews } from "@/components/chat/ChatAchievementShare";
import { ChatFestivalCards, ChatShareMenu } from "@/components/chat/ChatFestivalShare";
import { ChatGigCards, useChatGigPreviews } from "@/components/chat/ChatGigShare";
import { ChatReleaseCards, useChatReleasePreviews } from "@/components/chat/ChatReleaseShare";
import { ChatMentionSuggestions, displayChatMentions, mentionToken } from "@/components/chat/ChatMentionSuggestions";
import { ChatReactions, useChatReactions } from "@/components/chat/ChatReactions";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Link } from "react-router-dom";
import { ArrowDown, Check, Loader2, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useTranslation } from "@/hooks/useTranslation";
import { fmChatText } from "@/i18n/fmChat";
import { WORLD_CHAT_STARTERS, shouldOfferWorldChatStarters } from "@/features/chat-engagement/conversationStarters";
import { ReportSocialTargetDialog } from "@/features/social-safety/components/ReportSocialTargetDialog";
import { useChatRoom } from "./useChatRoom";
import { CHAT_COMMANDS, parseChatCommand, suggestChatCommands, type ChatCommandDestination } from "@/components/chat/chatCommands";
import { ChatPlayerMenu, type ChatPlayerTarget } from "@/components/chat/ChatPlayerMenu";
import { toast } from "sonner";
import { DEFAULT_CHAT_APPEARANCE, CHAT_TEXT_CLASS, type ChatAppearance } from "@/components/chat/chatAppearance";

interface ChatRoomViewProps {
  channelKey: string | null;
  appearance?: Readonly<ChatAppearance>;
  onMessagePlayer?: (player: ChatPlayerTarget) => void;
  onChatNavigate?: (destination: ChatCommandDestination) => boolean;
  emptyMessage?: string;
  lockedMessage?: string | null;
  placeholder?: string;
}

export function ChatRoomView(props: ChatRoomViewProps) {
  const { profileId, userId } = useActiveProfile();
  return <ScopedChatRoomView key={JSON.stringify([userId, profileId, props.channelKey, Boolean(props.lockedMessage)])} {...props} />;
}

function ScopedChatRoomView({
  channelKey,
  emptyMessage,
  lockedMessage = null,
  placeholder,
  appearance = DEFAULT_CHAT_APPEARANCE,
  onMessagePlayer,
  onChatNavigate,
}: ChatRoomViewProps) {
  const { profileId, userId } = useActiveProfile();
  const compact = appearance.density === "compact";
  const textClass = CHAT_TEXT_CLASS[appearance.fontSize];
  const { language } = useTranslation();
  const { messages, loading, sending, error, sendMessage, refetch, connectionStatus, loadOlder, loadingOlder, historyLimit, hasOlder, historyLimitReached } = useChatRoom(
    lockedMessage ? null : channelKey,
  );
  const recruitmentPreviews = useChatRecruitmentPreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const achievementPreviews = useChatAchievementPreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const gigPreviews = useChatGigPreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const releasePreviews = useChatReleasePreviews(messages.filter(msg => msg.channel === channelKey), profileId);
  const reactionState = useChatReactions(messages, profileId);
  const [draft, setDraft] = useState("");
  const [actionMessageId, setActionMessageId] = useState<string | null>(null);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const suggestions = onChatNavigate ? (commandsOpen && !draft.trim() ? CHAT_COMMANDS : suggestChatCommands(draft)) : [];
  const isLocalCommand = !!onChatNavigate && !!parseChatCommand(draft);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const activeSend = useRef(false);
  const retryAttempt = useRef<{ id: ReturnType<Crypto["randomUUID"]>; body: string; replyId: string | null } | null>(null);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  const [outbox, setOutbox] = useState<Array<{ id: string; body: string; status: "sending" | "sent" }>>([]);
  useEffect(() => {
    const received = new Set(messages.map(message => message.id));
    setOutbox(current => current.some(item => received.has(item.id)) ? current.filter(item => !received.has(item.id)) : current);
  }, [messages]);
  const visibleOutbox = outbox.filter(item => !messages.some(message => message.id === item.id));
  const [reply, setReply] = useState<{ id: string; displayName: string; message: string; channel: string } | null>(null);
  const selectedReply = reply?.channel === channelKey ? reply : null;

  // History can confirm a committed send after both the insert and lookup timed out.
  useEffect(() => {
    const attempt = retryAttempt.current;
    if (!deliveryFailed || !attempt || !userId || !profileId) return;
    const confirmed = messages.some(message =>
      message.id === attempt.id && message.user_id === userId &&
      message.profile_id === profileId && message.channel === channelKey &&
      message.message === attempt.body && (message.reply_to_id ?? null) === attempt.replyId
    );
    if (!confirmed) return;
    retryAttempt.current = null;
    setDeliveryFailed(false);
    if (draft.trim() === attempt.body && (selectedReply?.id ?? null) === attempt.replyId) {
      setDraft("");
      setReply(null);
    }
  }, [deliveryFailed, messages, userId, profileId, channelKey, draft, selectedReply]);

  useEffect(() => {
    setDraft("");
    setReply(null);
  }, [channelKey, profileId]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const resolvedEmptyMessage = emptyMessage ?? fmChatText(language, "defaultEmpty");
  const resolvedPlaceholder = placeholder ?? fmChatText(language, "defaultPlaceholder");
  const lastMessageAt = messages[messages.length - 1]?.created_at ?? null;
  const showStarterPrompts = !loading && !error && shouldOfferWorldChatStarters(channelKey, lastMessageAt);

  const {isFollowing, hasNewMessages, jumpToLatest, jumpToMessage, pauseFollowing} = useChatFollowBottom(scrollRef,JSON.stringify([channelKey,profileId]),visibleOutbox[visibleOutbox.length-1]?.id ?? messages[messages.length-1]?.id);

  const [searchOpen, setSearchOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const searchResults = useMemo(() => !error && !loading ? findLoadedChatMessages(messages, historySearch) : [], [messages, historySearch, error, loading]);
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);
  const currentMatch = searchResults.findIndex(row => row.id === selectedMatch);
  const dayEntries = useMemo(() => {
    const days = new Map<string, string>();
    if (!error && !loading) for (const row of messages) {
      const day = new Date(row.created_at).toLocaleDateString();
      if (!days.has(day)) days.set(day, row.id);
    }
    return Array.from(days.entries());
  }, [messages, error, loading]);
  const scrollAnchor = useRef<{ id: string; offset: number; limit: number } | null>(null);
  const expandHistory = () => {
    if (!hasOlder || historyLimitReached || loadingOlder || error || loading) return;
    const viewport = scrollRef.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]");
    const top = viewport?.getBoundingClientRect().top;
    if (viewport && top !== undefined) {
      const anchor = Array.from(viewport.querySelectorAll<HTMLElement>('[id^="room-message-"]')).find(row => row.getBoundingClientRect().bottom > top);
      if (anchor) scrollAnchor.current = { id: anchor.id, offset: anchor.getBoundingClientRect().top - top, limit: historyLimit };
    }
    pauseFollowing();
    loadOlder();
  };
  useLayoutEffect(() => {
    const anchor = scrollAnchor.current;
    if (!anchor) return;
    if (error || (!loadingOlder && historyLimit <= anchor.limit)) { scrollAnchor.current = null; return; }
    if (historyLimit <= anchor.limit) return;
    const viewport = scrollRef.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]");
    const target = document.getElementById(anchor.id);
    if (viewport && target && viewport.contains(target)) {
      viewport.scrollTop += target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - anchor.offset;
    }
    scrollAnchor.current = null;
  }, [historyLimit, loadingOlder, error, messages]);
  const moveMatch = (direction: number) => {
    if (!searchResults.length) return;
    const next = currentMatch < 0 ? (direction > 0 ? 0 : searchResults.length - 1) : (currentMatch + direction + searchResults.length) % searchResults.length;
    const row = searchResults[next];
    setSelectedMatch(row.id);
    jumpToMessage(row.id);
  };

  const readMarker = useChatReadMarker({ userId, profileId, channel: channelKey, rows: messages, ready: !loading && !error && !lockedMessage, isFollowing });

  if (lockedMessage) {
    return (
      <div className="flex-1 flex items-center justify-center px-3 text-center text-xs text-fm-fg-muted">
        {lockedMessage}
      </div>
    );
  }

  const handleSend = async () => {
    const text = draft;
    const body = text.trim();
    const replyId = selectedReply?.id ?? null;
    if (!body || sending || activeSend.current) return;
    const command = onChatNavigate ? parseChatCommand(body) : null;
    if (command) {
      if (command === "commands") {
        setCommandsOpen(true);
      } else if (command === "latest") {
        jumpToLatest();
        setCommandsOpen(false);
      } else if (!onChatNavigate?.(command)) {
        toast.error("That chat channel is not available to your current character.");
        return;
      } else {
        setCommandsOpen(false);
      }
      setDraft("");
      setReply(null);
      setDeliveryFailed(false);
      retryAttempt.current = null;
      return;
    }
    if (connectionStatus === "offline") return;
    setCommandsOpen(false);
    const previous = retryAttempt.current;
    const attempt = previous?.body === body && previous.replyId === replyId
      ? previous : { id: crypto.randomUUID(), body, replyId };
    retryAttempt.current = attempt;
    activeSend.current = true;
    setDeliveryFailed(false);
    setOutbox(current => [...current.filter(item => item.id !== attempt.id), { id: attempt.id, body, status: "sending" }]);
    jumpToLatest();
    try {
      const ok = await sendMessage(body, replyId, attempt.id);
      if (ok) {
        retryAttempt.current = null;
        setOutbox(current => current.map(item => item.id === attempt.id ? { ...item, status: "sent" } : item));
        setDraft(current => current === text ? "" : current);
        setReply(current => current?.id === replyId ? null : current);
      } else {
        setOutbox(current => current.filter(item => item.id !== attempt.id));
        setDeliveryFailed(true);
      }
    } finally {
      activeSend.current = false;
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-fm-border px-3 py-1.5 text-[11px] text-fm-fg-muted">
        <span role="status" className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", connectionStatus === "live" ? "bg-emerald-500" : connectionStatus === "offline" ? "bg-red-500" : "bg-amber-500")} />{connectionStatus === "live" ? "Live chat" : connectionStatus === "offline" ? "Offline" : connectionStatus === "reconnecting" ? "Reconnecting · history sync available" : "Connecting…"}</span>
        <button type="button" aria-expanded={searchOpen} onClick={() => { setSearchOpen(value => !value); setHistorySearch(""); setSelectedMatch(null); }} className="rounded px-1 hover:text-fm-fg focus-visible:ring-2">Search history</button>
        {connectionStatus !== "live" && connectionStatus !== "offline" && <button type="button" onClick={() => void refetch()} className="rounded px-1 hover:text-fm-fg focus-visible:ring-2">Refresh history</button>}
      </div>
      {searchOpen && <div className="shrink-0 space-y-2 border-b border-fm-border bg-fm-panel-2 px-3 py-2 text-xs">
        <input aria-label="Search loaded messages" placeholder="Search loaded messages or players…" maxLength={100} className="w-full rounded border border-fm-border bg-fm-panel p-2" value={historySearch} onChange={event => {setHistorySearch(event.target.value);setSelectedMatch(null);}} onKeyDown={event => {if(event.key==="Enter" && !event.nativeEvent.isComposing){event.preventDefault();moveMatch(event.shiftKey?-1:1);}}} />
        <div className="flex flex-wrap items-center gap-2">
          <span role="status">{historySearch.trim() ? `${searchResults.length} matches in loaded history` : "Search only loaded messages"}</span>
          <button type="button" className="rounded border px-2 py-1 disabled:opacity-50" disabled={!searchResults.length} onClick={() => moveMatch(-1)}>Previous</button>
          <button type="button" className="rounded border px-2 py-1 disabled:opacity-50" disabled={!searchResults.length} onClick={() => moveMatch(1)}>Next</button>
          {currentMatch >= 0 && <span>{currentMatch + 1}/{searchResults.length}</span>}
          <select aria-label="Jump to date in loaded history" value="" disabled={!dayEntries.length} onChange={event => {if(event.target.value) jumpToMessage(event.target.value);}} className="max-w-full rounded border border-fm-border bg-fm-panel p-1">
            <option value="">Jump to date…</option>
            {dayEntries.map(([day,id]) => <option key={day} value={id}>{day}</option>)}
          </select>
        </div>
      </div>}
      {readMarker.firstUnreadId && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-fm-border bg-fm-panel-2 px-3 py-1.5 text-xs"><button type="button" className="font-medium text-fm-accent hover:underline" onClick={() => jumpToMessage(readMarker.firstUnreadId!)}>{readMarker.unreadCount} newer in recent history · Jump to first</button><button type="button" className="text-fm-fg-muted hover:underline" onClick={readMarker.markRead}>Mark room read</button></div>}
      <ScrollArea ref={scrollRef} className="flex-1 min-h-0">
        <div className={cn("space-y-0.5", compact ? "px-2 py-1" : "px-3 py-3")}>
          {!loading && !error && messages.length > 0 && <div className="flex flex-col items-center gap-1 pb-2 text-center text-[11px] text-fm-fg-muted">
            {hasOlder && !historyLimitReached ? <Button type="button" size="sm" variant="outline" disabled={loadingOlder} onClick={expandHistory}>{loadingOlder ? "Loading older messages…" : "Load older messages"}</Button> : <span>{hasOlder ? "Recent history limit reached" : "Beginning of available history"}</span>}
            <span>{messages.length} messages loaded</span>
          </div>}
          {error ? (
            <div
              className="flex flex-col items-center justify-center gap-2 py-6 text-center text-xs text-fm-fg-muted"
              role="alert"
            >
              <span>{error}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-6 text-xs text-fm-fg-muted">
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> {fmChatText(language, "loading")}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-6 text-center text-xs text-fm-fg-muted">{resolvedEmptyMessage}</div>
          ) : (
            messages.map((msg, index) => {
              const mine = msg.profile_id === profileId;
              const mentionsMe = !mine && shouldNotifyChatMessage("mentions", msg.message, profileId);
              const player = msg.profile_id && !mine ? { profileId: msg.profile_id, displayName: msg.displayName, avatarUrl: msg.avatarUrl } : null;
              const mention = sending || !player ? undefined : () => {
                const next = (draft.trimEnd() + " " + mentionToken(msg)).trimStart() + " ";
                if (next.length > 500) { toast.error("Not enough space to mention this player."); return; }
                setDraft(next);
                composerRef.current?.focus();
              };
              const previous = messages[index - 1];
              const date = new Date(msg.created_at);
              const newDay = !previous || date.toDateString() !== new Date(previous.created_at).toDateString();
              const grouped = !newDay && previous && (previous.profile_id ?? previous.user_id) === (msg.profile_id ?? msg.user_id) && date.getTime() - new Date(previous.created_at).getTime() < 120000;
              return (
                <div key={msg.id} id={`room-message-${msg.id}`}>
                  {msg.id === readMarker.firstUnreadId && <div className="my-2 flex items-center gap-2 text-[11px] font-semibold text-fm-accent"><span className="h-px flex-1 bg-fm-accent/60" />New since last read position<span className="h-px flex-1 bg-fm-accent/60" /></div>}
                  {newDay && (
                    <div className="my-3 flex items-center gap-2 text-[10px] text-fm-fg-muted">
                      <span className="h-px flex-1 bg-fm-border" />
                      <time dateTime={msg.created_at}>{date.toLocaleDateString()}</time>
                      <span className="h-px flex-1 bg-fm-border" />
                    </div>
                  )}
                  <div className={cn("group flex rounded-md px-1 py-0.5 hover:bg-fm-panel-2 focus-within:bg-fm-panel-2", compact ? "gap-1.5" : "gap-2", !grouped && (compact ? "mt-1" : "mt-2.5"), mentionsMe && "border-l-2 border-amber-500 bg-amber-500/10", selectedMatch === msg.id && "ring-2 ring-inset ring-fm-accent")}>
                    {appearance.avatars && (grouped ? <div className={cn("shrink-0", compact ? "w-6" : "w-8")} /> : (() => {
                      const portrait = <Avatar className={cn("shrink-0", compact ? "h-6 w-6" : "h-8 w-8")}>
                        <AvatarImage src={msg.avatarUrl ?? undefined} alt="" />
                        <AvatarFallback className="bg-fm-panel-2 text-xs text-fm-accent">{msg.displayName.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>;
                      return player ? <ChatPlayerMenu player={player} showChevron={false} className="shrink-0 self-start" onMessage={onMessagePlayer} onMention={mention}>{portrait}</ChatPlayerMenu> : portrait;
                    })())}
                    <div className="min-w-0 flex-1">
                      {!grouped && (
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          {player ? <ChatPlayerMenu player={player} className="text-xs font-semibold text-fm-fg [overflow-wrap:anywhere]" onMessage={onMessagePlayer} onMention={mention}><span className="min-w-0">{msg.displayName}</span></ChatPlayerMenu> : msg.profile_id ? (
                            <Link to={`/player/${msg.profile_id}`} className="break-words text-xs font-semibold text-fm-accent hover:underline focus-visible:underline">{msg.displayName}</Link>
                          ) : <span className="break-words text-xs font-semibold text-fm-fg">{msg.displayName}</span>}
                          {mine && <span className="rounded bg-fm-accent/10 px-1 text-[10px] font-medium text-fm-accent">You</span>}
                          {appearance.timestamps && <time dateTime={msg.created_at} className="text-[10px] text-fm-fg-muted">{date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>}
                        </div>
                      )}
                      {msg.reply_to_id && (() => {
                        const parent = messages.find(m => m.id === msg.reply_to_id);
                        return parent ? <button type="button" className="mb-1 block max-w-full truncate border-l-2 border-fm-accent pl-2 text-left text-xs text-fm-fg-muted" onClick={() => document.getElementById(`room-message-${parent.id}`)?.scrollIntoView({ block: "center" })}>{parent.displayName}: {displayChatMentions(parent.message)}</button> : <p className="text-xs text-fm-fg-muted">Reply to an earlier message</p>;
                      })()}
                      {mentionsMe && <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-300">Mentioned you</span>}
                      <div className={cn("whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-snug text-fm-fg", textClass)}>{displayChatMentions(msg.message)}</div>
                      <ChatReleaseCards text={msg.message} releases={releasePreviews.data ?? []} />
                      <ChatGigCards text={msg.message} gigs={gigPreviews.data ?? []} />
                      <ChatFestivalCards text={msg.message} />
                      <ChatAchievementCards text={msg.message} senderProfileId={msg.profile_id} achievements={achievementPreviews.data ?? []} />
                      <ChatRecruitmentCards text={msg.message} adverts={recruitmentPreviews.data ?? []} />
                      <div className="flex flex-wrap items-center gap-1">
                        <ChatReactions messageId={msg.id} state={reactionState} />
                        <ChatMessageActions sender={msg.displayName} body={displayChatMentions(msg.message)} open={actionMessageId === msg.id} onToggle={() => setActionMessageId(current => current === msg.id ? null : msg.id)} onReply={sending ? undefined : () => {setReply(msg);setActionMessageId(null);composerRef.current?.focus();}}>
                          {!mine && <>
                            <ChatPlayerSafety targetProfileId={msg.profile_id} displayName={msg.displayName} onChanged={()=>void refetch()} />
                            <ReportSocialTargetDialog
                              reportedProfileId={msg.profile_id}
                              targetType="chat_message"
                              targetId={msg.id}
                              triggerLabel={fmChatText(language, "reportMessage")}
                              context={{ surface: "fm_room_chat", channel: msg.channel }}
                            />
                          </>}
                        </ChatMessageActions>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          {visibleOutbox.map(item => <div key={item.id} className="mt-2 rounded-md border border-dashed border-fm-border bg-fm-panel-2 px-3 py-2">
            <div className="flex items-center gap-2 text-xs text-fm-fg-muted">
              <span className="font-semibold text-fm-accent">You</span>
              <span role="status" className="flex items-center gap-1">{item.status === "sending" ? <><Loader2 className="h-3 w-3 animate-spin" /> Sending…</> : <><Check className="h-3 w-3" /> Sent · syncing history</>}</span>
            </div>
            <p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere] text-fm-fg", textClass)}>{displayChatMentions(item.body)}</p>
          </div>)}
        </div>
      </ScrollArea>
      {!isFollowing && <div className="flex justify-center border-t border-fm-border bg-fm-panel px-2 py-1">
        <Button type="button" size="sm" variant="outline" onClick={jumpToLatest} className="gap-1"><ArrowDown className="h-3.5 w-3.5" />{hasNewMessages ? "New messages · Jump to latest" : "Jump to latest"}</Button>
      </div>}
      {showStarterPrompts && (
        <div className="space-y-1 border-t border-fm-border p-1.5">
          <p className="text-[10px] text-fm-fg-muted">Start a conversation — tap to fill a draft:</p>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="World Chat conversation starters">
            {WORLD_CHAT_STARTERS.map((prompt) => (
              <Button
                key={prompt}
                type="button"
                size="sm"
                variant="outline"
                className="h-auto min-h-11 max-w-[16rem] shrink-0 whitespace-normal text-left text-[11px]"
                disabled={sending}
                onClick={() => setDraft(prompt)}
              >
                {prompt}
              </Button>
            ))}
          </div>
        </div>
      )}
      <fieldset disabled={sending} className="min-w-0 shrink-0 border-0 p-0">
      {selectedReply && <div className="flex items-center gap-2 border-t border-fm-border px-3 py-2 text-xs"><div className="min-w-0 flex-1 truncate">Replying to {selectedReply.displayName}: {displayChatMentions(selectedReply.message)}</div><button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}><X className="h-4 w-4" /></button></div>}
      <ChatShareMenu key={JSON.stringify([channelKey, profileId])} draft={draft} onChange={setDraft} profileId={profileId} />
      <ChatMentionSuggestions key={JSON.stringify([channelKey, profileId])} draft={draft} messages={messages.filter(msg => msg.channel === channelKey)} profileId={profileId} onChange={setDraft} />
      <div className={cn("border-t border-fm-border bg-fm-panel-2", compact ? "p-1.5" : "p-3")}>
        {suggestions.length > 0 && <div className="mb-2 max-h-36 overflow-y-auto rounded border border-fm-border bg-fm-panel p-1" aria-label="Available chat commands" role="group">
          {suggestions.map(item => <button key={item.command} type="button" className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-fm-panel-2 focus-visible:ring-2" onClick={() => {setDraft(item.command); setCommandsOpen(false); composerRef.current?.focus();}}><span className="font-mono font-semibold text-fm-accent">{item.command}</span><span className="text-fm-fg-muted">{item.description}</span></button>)}
        </div>}
        <ChatComposerEmoji draft={draft} onChange={setDraft} inputRef={composerRef} limit={500} disabled={sending} />
        <div className="flex items-end gap-2">
        <Textarea
          ref={composerRef}
          disabled={sending}
          rows={compact ? 1 : 2}
          value={draft}
          onChange={(event) => {setDraft(event.target.value); setCommandsOpen(false);}}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void handleSend();
            }
          }}
          placeholder={resolvedPlaceholder}
          maxLength={500}
          className={cn("max-h-32 min-w-0 resize-y", compact ? "min-h-10" : "min-h-[3rem]", textClass)}
          aria-label={resolvedPlaceholder}
        />
        <Button
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => void handleSend()}
          disabled={sending || !draft.trim() || (connectionStatus === "offline" && !isLocalCommand)}
          aria-label={fmChatText(language, "sendMessage")}
        >
          <Send className="h-4 w-4" />
        </Button>
        </div>
        <div className="mt-1 flex justify-between gap-2 text-[10px] text-fm-fg-muted"><span>Enter to send · Shift+Enter for a new line{onChatNavigate && <> · <button type="button" disabled={!!draft.trim() && !suggestChatCommands(draft).length} aria-expanded={commandsOpen || suggestions.length > 0} onClick={() => {if (draft.trim()) setDraft("");setCommandsOpen(v => !v);}} className="underline hover:text-fm-fg focus-visible:ring-2">Commands</button></>}</span><span className={cn("tabular-nums", draft.length >= 480 && "text-fm-accent")}>{draft.length}/500</span></div>
        {connectionStatus === "offline" && <p className="mt-2 text-xs text-fm-fg-muted">You are offline. Keep writing and send when you reconnect.</p>}
        {deliveryFailed && <p role="alert" className="mt-2 text-xs text-destructive">Delivery not confirmed. Your draft is preserved; send again to retry.</p>}
      </div>
      </fieldset>
    </div>
  );
}

export default ChatRoomView;
