import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { filterInboxView, needsInboxAttention, type InboxView } from "@/lib/inboxPresentation";
import { useLocation, useNavigate } from "react-router-dom";
import { Inbox as InboxIcon } from "lucide-react";
import { useUnifiedInbox } from "@/hooks/useUnifiedInbox";
import { resolveNotificationActionPath } from "@/mobile/routeRegistry";
import { EmptyState } from "../components/EmptyState";
import { MobileInstantChat } from "../components/MobileInstantChat";
import { MobileEntityCard, MobileErrorState, MobileLoadingSkeleton, MobilePageShell, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";

const fmt = (d?: string | null) => d ? new Date(d).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Now";

function ChatPage() {
  return <MobilePageShell>
    <MobileSectionHeader eyebrow="Communication" title="Game Chat" description="Live in-game chat rooms and messages." />
    <MobileInstantChat />
  </MobilePageShell>;
}

function InboxPage() {
  const navigate = useNavigate();
  const inbox = useUnifiedInbox();
  const [view, setView] = useState<InboxView>("all");
  const [query, setQuery] = useState("");
  const visible = filterInboxView(inbox.messages, view, query);
  return <MobilePageShell>
    <MobileSectionHeader eyebrow="Communication" title="Inbox" description="Game messages, activity outcomes and alerts." />
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter inbox">{(["all", "unread", "attention"] as const).map(value => <Button key={value} size="sm" className="min-h-11" variant={view === value ? "default" : "outline"} aria-pressed={view === value} onClick={() => setView(value)}>{value === "all" ? "All" : value === "unread" ? `Unread (${inbox.unreadCount})` : `Needs attention (${inbox.messages.filter(message => needsInboxAttention(message)).length})`}</Button>)}</div>
    <Input className="min-h-11" aria-label="Search inbox" placeholder="Search messages" value={query} onChange={event => setQuery(event.target.value)} />
    {inbox.unreadCount > 0 && <div className="flex justify-end"><button className="rm-tap rounded-xl border px-3 py-2 text-xs font-semibold" onClick={inbox.markAllAsRead}>Mark all read</button></div>}
    {inbox.partialError && inbox.messages.length > 0 && !inbox.isLoading && <div role="alert" className="rounded-xl border border-amber-500/40 p-3 text-sm">Some inbox updates could not be loaded. <button className="underline" onClick={() => void inbox.refetch()}>Retry</button></div>}
    {inbox.isLoading ? <MobileLoadingSkeleton /> : inbox.error ? <MobileErrorState message="Inbox could not be loaded." onRetry={() => void inbox.refetch()} /> : inbox.messages.length === 0 && inbox.partialError ? <MobileErrorState message="Some inbox updates could not be loaded. Retry to check for missing messages." onRetry={() => void inbox.refetch()} /> : inbox.messages.length === 0 ? <EmptyState title="Inbox is clear" message="New game messages, outcomes and alerts will appear here." /> : visible.length === 0 ? <EmptyState title="No matching messages" message="Try another filter or search." /> : <div className="space-y-2">{visible.map(message => {
      const route = message.action_type === "navigate" && typeof message.action_data?.route === "string" ? message.action_data.route : null;
      return <MobileEntityCard key={message.id} title={message.title} subtitle={`${message.message} • ${fmt(message.created_at)}`} icon={<InboxIcon />} meta={<MobileStatusBadge tone={message.is_read ? "neutral" : "danger"}>{message.is_read ? "Read" : "New"}</MobileStatusBadge>} onPress={() => { inbox.markAsRead(message.id); if (route) navigate(resolveNotificationActionPath(route) ?? "/mobile/inbox"); }} />;
    })}</div>}
  </MobilePageShell>;
}

export default function MobileSocial() {
  const { pathname } = useLocation();
  return pathname === "/mobile/chat" ? <ChatPage /> : <InboxPage />;
}
