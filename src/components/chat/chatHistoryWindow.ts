import { mergeChatTail, type ChatHistoryCursor } from "./chatHistoryTail";

export const CHAT_HISTORY_PAGE_SIZE = 80;
export const CHAT_HISTORY_MAX = 320;

export function nextChatHistoryLimit(current: number) {
  return Math.min(CHAT_HISTORY_MAX, current + CHAT_HISTORY_PAGE_SIZE);
}

export function resolveChatHistoryWindow<T extends ChatHistoryCursor>(descending: T[], limit: number, previous?: { rows: T[]; hasOlder: boolean }) {
  // Fetch one extra row so a full page does not falsely promise more history.
  const tail = descending.slice(0, limit).reverse();
  const rows = previous ? mergeChatTail(previous.rows, tail, limit) : tail;
  const hasOlder = descending.length > limit || (!!previous && (previous.hasOlder || previous.rows.some(row => !rows.some(visible => visible.id === row.id))));
  return { rows, hasOlder };
}

export function findLoadedChatMessages<T extends { id: string; message: string; displayName: string }>(rows: readonly T[], search: string) {
  const term = search.trim().toLocaleLowerCase();
  if (!term) return [];
  return rows.filter(row => {
    const body = row.message.replace(/@\[([^\]\r\n]+)\]\([0-9a-f-]{36}\)/gi, "@$1");
    return body.toLocaleLowerCase().includes(term) || row.displayName.toLocaleLowerCase().includes(term);
  });
}
