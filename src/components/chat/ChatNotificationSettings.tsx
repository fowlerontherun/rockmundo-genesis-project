import { useMemo, useState } from "react";
import { NOTIFICATION_ROOMS, notificationPreferencesKey, normalizeNotificationPreferences, readNotificationPreferences, writeNotificationPreferences, type ChatNotificationPreferences, type NotificationMode, type NotificationRoom } from "./chatNotificationPreferences";

function storage() {
  try { return window.localStorage; } catch { return undefined; }
}

export function useChatNotificationPreferences(userId: string | null, profileId: string | null) {
  const key = userId && profileId ? notificationPreferencesKey(userId, profileId) : null;
  const stored = useMemo(() => readNotificationPreferences(storage(), key), [key]);
  const [snapshot, setSnapshot] = useState<{ key: string | null; value: ChatNotificationPreferences } | null>(null);
  const preferences = snapshot?.key === key ? snapshot.value : stored;
  const setMode = (room: NotificationRoom, mode: NotificationMode) => {
    if (!key) return;
    const value = normalizeNotificationPreferences({ ...preferences, [room]: mode });
    setSnapshot({ key, value });
    writeNotificationPreferences(storage(), key, value);
  };
  return { preferences, setMode };
}

const labels: Record<NotificationRoom, string> = { world: "World", help: "Help", recruit: "Recruitment", band: "Band" };

export function ChatNotificationSettings({ value, onChange }: { value: ChatNotificationPreferences; onChange: (room: NotificationRoom, mode: NotificationMode) => void }) {
  return <section className="space-y-2" aria-label="Channel notifications">
    <h3 className="text-sm font-semibold text-fm-fg">Channel notifications</h3>
    <p className="text-xs text-fm-fg-muted">Control new-message badges in the desktop dock. Mentions use selected @player tags. Muted messages remain readable. Private messages and local rooms have separate notification behaviour.</p>
    {NOTIFICATION_ROOMS.map(room => <label key={room} className="flex flex-wrap items-center justify-between gap-2 text-xs text-fm-fg">
      {labels[room]}
      <select aria-label={labels[room] + " notifications"} value={value[room]} onChange={e => onChange(room, e.target.value as NotificationMode)} className="min-w-[9rem] max-w-full rounded border border-fm-border bg-fm-panel p-2 text-xs text-fm-fg">
        {room === "world" && <option value="auto">Automatically open chat</option>}
        <option value="badge">All messages · badge</option>
        <option value="mentions">Mentions only</option>
        <option value="off">Muted</option>
      </select>
    </label>)}
    <p className="text-xs text-fm-fg-muted">Saved for this character on this device. Changing a mode clears that channel's current badge.</p>
  </section>;
}
