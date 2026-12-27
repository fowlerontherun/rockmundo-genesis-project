import type { ChatCommandDestination } from "./chatCommands";

export type ChatChannelId = Exclude<ChatCommandDestination, "online">;
export const CHAT_CHANNEL_IDS: readonly ChatChannelId[] = ["world", "help", "recruit", "city", "nightclub", "festival", "band", "friends"];
export const REQUIRED_CHAT_CHANNELS: readonly ChatChannelId[] = ["world", "friends"];
export const CHAT_CHANNEL_DESCRIPTIONS: Record<ChatChannelId, string> = {
  world: "General music and community conversation",
  help: "Game questions and player support",
  recruit: "Find musicians and band opportunities",
  city: "Conversation in your current city",
  nightclub: "Chat in an active nightclub session",
  festival: "Checked-in attendees of a festival edition",
  band: "Your band's private room",
  friends: "Friends and private conversations",
};

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function normalizeChannelShortcuts(value: unknown): ChatChannelId[] {
  if (!Array.isArray(value)) return [...CHAT_CHANNEL_IDS];
  return CHAT_CHANNEL_IDS.filter(id => REQUIRED_CHAT_CHANNELS.includes(id) || value.includes(id));
}

export function channelShortcutsKey(userId: string, profileId: string) {
  return "rockmundo-chat-shortcuts:v1:" + JSON.stringify([userId, profileId]);
}

export function readChannelShortcuts(storage: StorageLike | undefined, key: string | null): ChatChannelId[] {
  try {
    const raw = key && storage?.getItem(key);
    return normalizeChannelShortcuts(raw ? JSON.parse(raw) : null);
  } catch { return normalizeChannelShortcuts(null); }
}

export function writeChannelShortcuts(storage: StorageLike | undefined, key: string | null, value: ChatChannelId[]) {
  try { if (key) storage?.setItem(key, JSON.stringify(normalizeChannelShortcuts(value))); }
  catch { /* Local storage may be unavailable. */ }
}

export function visibleChannelShortcuts(shortcuts: readonly ChatChannelId[], active: ChatChannelId) {
  return CHAT_CHANNEL_IDS.filter(id => shortcuts.includes(id) || id === active || REQUIRED_CHAT_CHANNELS.includes(id));
}
