import type { InboxMessage } from "@/hooks/useInbox";

export type InboxView = "all" | "unread" | "attention";
export function needsInboxAttention(message: InboxMessage, now = Date.now()) {
  if (message.expires_at && Date.parse(message.expires_at) <= now) return false;
  return message.action_type === "collaboration_invite" || message.action_type === "gig_absence_decision" ||
    (!message.is_read && (message.priority === "urgent" || message.priority === "high" || Boolean(message.action_type)));
}
export function filterInboxView(messages: InboxMessage[], view: InboxView, query: string, now = Date.now()) {
  const term = query.trim().toLowerCase();
  return messages.filter(message => {
    if (view === "unread" && message.is_read) return false;
    if (view === "attention" && !needsInboxAttention(message, now)) return false;
    return !term || [message.title, message.message, message.category].some(value => value.toLowerCase().includes(term));
  });
}
