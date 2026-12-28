export type ChatReadMarker = { id: string; created_at: string };
type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function chatReadMarkerKey(userId: string, profileId: string, channel: string) {
  return "rockmundo-chat-read:v1:" + JSON.stringify([userId, profileId, channel]);
}

export function normalizeChatReadMarker(value: unknown): ChatReadMarker | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<ChatReadMarker>;
  if (typeof row.id !== "string" || !row.id || typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at))) return null;
  return { id: row.id, created_at: row.created_at };
}

// Compare timestamp strings at microsecond precision when supplied by Postgres.
// Date.parse alone drops the final three fractional digits.
function timestampKey(value: string) {
  const millis = Date.parse(value);
  const fraction = /\.(\d+)(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.exec(value)?.[1] ?? "";
  return millis * 1000 + Number(fraction.padEnd(6, "0").slice(3, 6));
}

export function compareChatReadMarkers(a: ChatReadMarker, b: ChatReadMarker) {
  return timestampKey(a.created_at) - timestampKey(b.created_at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function readChatMarker(storage: StorageLike | undefined, key: string | null): ChatReadMarker | null {
  try { const raw = key && storage?.getItem(key); return normalizeChatReadMarker(raw ? JSON.parse(raw) : null); }
  catch { return null; }
}

export function advanceChatMarker(storage: StorageLike | undefined, key: string | null, candidate: ChatReadMarker) {
  const next = normalizeChatReadMarker(candidate);
  if (!key || !next) return;
  try {
    const current = readChatMarker(storage, key);
    if (!current || compareChatReadMarkers(next, current) > 0) storage?.setItem(key, JSON.stringify(next));
  } catch { /* Storage unavailable; never prevent chat use. */ }
}

export function firstUnreadMessage<T extends ChatReadMarker>(rows: readonly T[], marker: ChatReadMarker | null, isOwn: (row: T) => boolean): T | undefined {
  if (!marker) return undefined;
  return rows.find(row => compareChatReadMarkers(row, marker) > 0 && !isOwn(row));
}
