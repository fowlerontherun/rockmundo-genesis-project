import { useEffect, useMemo, useRef, useState } from "react";
import { advanceChatMarker, chatReadMarkerKey, compareChatReadMarkers, firstUnreadMessage, readChatMarker, type ChatReadMarker } from "./chatReadMarkers";

function storage() {
  try { return window.localStorage; } catch { return undefined; }
}

type Row = ChatReadMarker & { profile_id: string | null; user_id: string; channel: string };

export function useChatReadMarker({ userId, profileId, channel, rows, ready, isFollowing }: {
  userId: string | null; profileId: string | null; channel: string | null;
  rows: readonly Row[]; ready: boolean; isFollowing: boolean;
}) {
  // The parent is keyed by account, character and actual channel (including band ID).
  const key = userId && profileId && channel ? chatReadMarkerKey(userId, profileId, channel) : null;
  const initial = useMemo(() => readChatMarker(storage(), key), [key]);
  const acknowledged = useRef<{ key: string; pending: boolean } | null>(null);
  const [boundary, setBoundary] = useState<{ key: string | null; marker: ChatReadMarker | null } | null>(null);
  const marker = boundary?.key === key ? boundary.marker : initial;
  const scopedRows = ready && key ? rows.filter(row => row.channel === channel) : [];
  const latest = scopedRows[scopedRows.length - 1];
  const own = (row: Row) => row.profile_id === profileId || (!row.profile_id && row.user_id === userId);
  const firstUnread = firstUnreadMessage(scopedRows, marker, own);
  const unreadCount = marker ? scopedRows.filter(row => !own(row) && compareChatReadMarkers(row, marker) > 0).length : 0;

  useEffect(() => {
    if (!key || !latest || !ready) return;
    if (acknowledged.current?.key !== key) acknowledged.current = { key, pending: !!firstUnread };
    const save = () => {
      if (acknowledged.current?.pending || !isFollowing || document.visibilityState !== "visible") return;
      advanceChatMarker(storage(), key, latest);
      // Following the live tail advances the saved cursor and visible boundary.
      if (!marker || compareChatReadMarkers(latest, marker) > 0) setBoundary({ key, marker: latest });
    };
    save();
    document.addEventListener("visibilitychange", save);
    return () => document.removeEventListener("visibilitychange", save);
  }, [key, latest, ready, isFollowing, marker, firstUnread]);

  const markRead = () => {
    if (!key || !latest || !ready || document.visibilityState !== "visible") return;
    acknowledged.current = { key, pending: false };
    advanceChatMarker(storage(), key, latest);
    setBoundary({ key, marker: latest });
  };
  return { firstUnreadId: firstUnread?.id, unreadCount, markRead };
}
