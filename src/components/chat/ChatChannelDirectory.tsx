import { useMemo, useState } from "react";
import { Pin, PinOff, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHAT_CHANNEL_DESCRIPTIONS, CHAT_CHANNEL_IDS, REQUIRED_CHAT_CHANNELS, channelShortcutsKey, readChannelShortcuts, writeChannelShortcuts, normalizeChannelShortcuts, type ChatChannelId } from "./chatChannelPreferences";

function storage() {
  try { return window.localStorage; } catch { return undefined; }
}

export function useChatChannelShortcuts(userId: string | null, profileId: string | null) {
  const key = userId && profileId ? channelShortcutsKey(userId, profileId) : null;
  const stored = useMemo(() => readChannelShortcuts(storage(), key), [key]);
  const [snapshot, setSnapshot] = useState<{ key: string | null; value: ChatChannelId[] } | null>(null);
  const shortcuts = snapshot?.key === key ? snapshot.value : stored;
  const update = (value: ChatChannelId[]) => {
    if (!key) return;
    const normalized = normalizeChannelShortcuts(value);
    setSnapshot({ key, value: normalized });
    writeChannelShortcuts(storage(), key, normalized);
  };
  return {
    shortcuts,
    toggle: (id: ChatChannelId) => {
      if (REQUIRED_CHAT_CHANNELS.includes(id)) return;
      update(shortcuts.includes(id) ? shortcuts.filter(value => value !== id) : [...shortcuts, id]);
    },
    reset: () => update([...CHAT_CHANNEL_IDS]),
  };
}

export function ChatChannelDirectory({ rooms, shortcuts, onToggle, onReset, onOpen, onClose, hasBand }: {
  rooms: ReadonlyArray<{ id: ChatChannelId; label: string }>;
  shortcuts: readonly ChatChannelId[];
  onToggle: (id: ChatChannelId) => void;
  onReset: () => void;
  onOpen: (id: ChatChannelId) => void;
  onClose: () => void;
  hasBand: boolean;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const matches = rooms.filter(room => (room.label + " " + CHAT_CHANNEL_DESCRIPTIONS[room.id]).toLowerCase().includes(term));
  return <section className="flex max-h-[60%] min-h-0 shrink-0 flex-col overflow-hidden border-b border-fm-border bg-fm-panel" aria-label="Chat channel directory">
    <div className="space-y-2 px-3 pt-3 pb-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Channels</h3>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>Done</Button>
      </div>
      <label className="flex items-center gap-2 rounded border border-fm-border px-2">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input aria-label="Find a chat channel" value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a channel…" className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:ring-2" />
      </label>
      <p className="text-xs text-muted-foreground">Pin channels to your tab bar. Unpinning only hides a shortcut; access and notifications do not change.</p>
    </div>
    <div className="min-h-0 overflow-y-auto px-3 pb-2">
      {matches.length === 0 && <p className="py-3 text-xs text-muted-foreground">No matching channels.</p>}
      {matches.map(room => {
        const required = REQUIRED_CHAT_CHANNELS.includes(room.id);
        const pinned = shortcuts.includes(room.id);
        const locked = room.id === "band" && !hasBand;
        return <div key={room.id} className="flex items-center gap-2 border-b border-fm-border py-2 last:border-0">
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => onOpen(room.id)} className="text-left text-sm font-semibold hover:underline focus-visible:ring-2">{room.label}</button>
            <p className="text-xs text-muted-foreground">{CHAT_CHANNEL_DESCRIPTIONS[room.id]}{locked ? " · Join a band first" : ""}</p>
          </div>
          <Button type="button" size="sm" variant={pinned ? "secondary" : "outline"} disabled={required} aria-pressed={pinned} aria-label={required ? room.label + " always pinned" : (pinned ? "Unpin " : "Pin ") + room.label} onClick={() => onToggle(room.id)}>
            {pinned ? <PinOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Pin className="h-3.5 w-3.5" aria-hidden="true" />}
            <span className="ml-1">{required ? "Always" : pinned ? "Pinned" : "Pin"}</span>
          </Button>
        </div>;
      })}
    </div>
    <div className="shrink-0 px-3 pb-2"><Button type="button" variant="ghost" size="sm" onClick={onReset}>Restore all shortcuts</Button></div>
  </section>;
}
