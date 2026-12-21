import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { inboxDisplayCount } from "@/components/media/socialPresentation";
import { useMemo, useState } from "react";
import { Inbox as InboxIcon, CheckCheck } from "lucide-react";
import { isThisWeek, isToday, isYesterday } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  type InboxCategory,
  type InboxMessage as InboxMessageType,
} from "@/hooks/useInbox";
import { useUnifiedInbox } from "@/hooks/useUnifiedInbox";
import { InboxMessage } from "@/components/inbox/InboxMessage";
import { InboxFilters } from "@/components/inbox/InboxFilters";
import { InboxEmptyState } from "@/components/inbox/InboxEmptyState";
import { Input } from "@/components/ui/input";
import { filterInboxView, needsInboxAttention, type InboxView } from "@/lib/inboxPresentation";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

type DateGroup = "today" | "yesterday" | "this_week" | "older";

function getDateGroup(dateStr: string): DateGroup {
  const date = new Date(dateStr);
  if (isToday(date)) return "today";
  if (isYesterday(date)) return "yesterday";
  if (isThisWeek(date)) return "this_week";
  return "older";
}

const dateGroupLabels: Record<DateGroup, string> = {
  today: "Today",
  yesterday: "Yesterday",
  this_week: "This Week",
  older: "Older",
};

export default function InboxPage() {
  const [view, setView] = useState<InboxView>("all");
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<InboxCategory | "all">("all");
  const {
    messages: allMessages,
    unreadCount,
    isLoading,
    error,
    partialError,
    markAsRead,
    markAllAsRead,
    archiveMessage,
    deleteMessage,
    refetch,
  } = useUnifiedInbox();

  const messages = useMemo(
    () => filterInboxView(activeFilter === "all" ? allMessages : allMessages.filter(message => message.category === activeFilter), view, query),
    [activeFilter, allMessages, view, query],
  );

  const groupedMessages = useMemo(() => {
    const groups: Record<DateGroup, InboxMessageType[]> = {
      today: [],
      yesterday: [],
      this_week: [],
      older: [],
    };

    messages.forEach((message) => {
      groups[getDateGroup(message.created_at)].push(message);
    });

    return groups;
  }, [messages]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allMessages.forEach((message) => {
      counts[message.category] = (counts[message.category] || 0) + 1;
    });
    return counts;
  }, [allMessages]);

  const hasMessages = messages.length > 0;
  const hasUnread = unreadCount > 0;
  const countsAvailable = !isLoading && !error && !partialError;
  const countLabel = (count: number) => uiV2Class ? inboxDisplayCount(count, countsAvailable) : count;

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Inbox"
      subtitle={
        uiV2Class && !countsAvailable ? "Inbox totals not yet verified" : hasUnread
          ? `${unreadCount} unread item${unreadCount !== 1 ? "s" : ""}`
          : "Messages, activity outcomes and game alerts in one place"
      }
      backTo="/home"
      backLabel="Back to Dashboard"
      icon={InboxIcon}
      headerActions={
        hasUnread ? (
          <Button
            variant="outline"
            size="sm"
            onClick={markAllAsRead}
            className="gap-2"
            aria-label="Mark all inbox messages read"
          >
            <CheckCheck className="h-4 w-4" />
            <span className="hidden sm:inline">Mark all read</span>
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Inbox view">
        {([{ id: "all", label: "All messages", count: allMessages.length }, { id: "unread", label: "Unread", count: unreadCount }, { id: "attention", label: "Needs attention", count: allMessages.filter(message => needsInboxAttention(message)).length }] as const).map(item => <Button key={item.id} size="sm" variant={view === item.id ? "default" : "outline"} aria-pressed={view === item.id} onClick={() => setView(item.id)}>{item.label} ({countLabel(item.count)})</Button>)}
        <Input className="sm:ml-auto sm:max-w-xs" aria-label="Search inbox" placeholder="Search messages" value={query} onChange={event => setQuery(event.target.value)} />
      </div>
      {uiV2Class && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground" role="status"><span>{isLoading ? "Loading inbox…" : `${messages.length} loaded matching items · ${countsAvailable ? "All inbox sources loaded" : "Counts incomplete"}`}</span><Button variant="outline" size="sm" onClick={() => void refetch()}>Refresh inbox</Button></div>}
      <InboxFilters
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        counts={categoryCounts}
      />

      {!isLoading && !error && partialError && (
        <div role="alert" className="rounded-lg border border-amber-500/40 p-3 text-sm text-muted-foreground">
          Some inbox updates could not be loaded, but available messages are shown.
          <Button variant="outline" size="sm" className="ml-2" onClick={() => void refetch()}>Retry updates</Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-muted animate-pulse rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center">
          <p className="text-sm font-medium">Inbox could not be loaded.</p>
          <p className="mt-1 text-xs text-muted-foreground">Your messages and notifications have not been changed.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : !hasMessages && partialError ? (
        <div role="alert" className="rounded-lg border border-amber-500/40 p-6 text-center">
          <p className="text-sm font-medium">Inbox updates could not all be loaded.</p>
          <p className="mt-1 text-xs text-muted-foreground">Your messages may still be waiting. Nothing has been cleared.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>Retry</Button>
        </div>
      ) : !hasMessages ? (
        <>{view !== "all" || query.trim() ? <div className="rounded-lg border p-6 text-center"><p>No matching messages.</p><Button variant="link" onClick={() => { setView("all"); setQuery(""); setActiveFilter("all"); }}>Clear filters</Button></div> : <InboxEmptyState filter={activeFilter} />}</>
      ) : (
        <div className={uiV2Class ? "space-y-3" : "space-y-6"}>
          {(Object.keys(dateGroupLabels) as DateGroup[]).map((group) => {
            const groupMessages = groupedMessages[group];
            if (groupMessages.length === 0) return null;

            return (
              <div key={group} className={uiV2Class ? "space-y-1" : "space-y-3"}>
                <h3 className="text-sm font-medium text-muted-foreground">
                  {dateGroupLabels[group]}
                </h3>
                <div className="space-y-2">
                  {groupMessages.map((message) => (
                    <InboxMessage
                      key={message.id}
                      message={message}
                      onMarkAsRead={markAsRead}
                      onArchive={archiveMessage}
                      onDelete={deleteMessage}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </FMPageScaffold>
  );
}
