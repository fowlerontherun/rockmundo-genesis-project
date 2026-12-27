export const NOTIFICATION_ROOMS = ["world", "help", "recruit", "band"] as const;
export type NotificationRoom = typeof NOTIFICATION_ROOMS[number];
export type NotificationMode = "auto" | "badge" | "mentions" | "off";
export type ChatNotificationPreferences = Record<NotificationRoom, NotificationMode>;

export function isNotificationRoom(value: string): value is NotificationRoom {
  return NOTIFICATION_ROOMS.some(room => room === value);
}

export function normalizeNotificationPreferences(value: unknown, legacyWorld?: unknown): ChatNotificationPreferences {
  const input = value && typeof value === "object" ? value as Partial<ChatNotificationPreferences> : {};
  const valid = (mode: unknown, world = false): mode is NotificationMode =>
    mode === "badge" || mode === "mentions" || mode === "off" || (world && mode === "auto");
  return {
    world: valid(input.world, true) ? input.world : valid(legacyWorld, true) ? legacyWorld : "badge",
    help: valid(input.help) ? input.help : "badge",
    recruit: valid(input.recruit) ? input.recruit : "badge",
    band: valid(input.band) ? input.band : "badge",
  };
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;
export function notificationPreferencesKey(userId: string, profileId: string) {
  return "rockmundo-chat-notifications:v1:" + JSON.stringify([userId, profileId]);
}
export function readNotificationPreferences(storage: StorageLike | undefined, key: string | null) {
  try {
    if (!key || !storage) return normalizeNotificationPreferences(null);
    const raw = storage.getItem(key);
    return normalizeNotificationPreferences(raw ? JSON.parse(raw) : null, storage.getItem("rockmundo-world-chat-notifications"));
  } catch { return normalizeNotificationPreferences(null); }
}
export function writeNotificationPreferences(storage: StorageLike | undefined, key: string | null, value: ChatNotificationPreferences) {
  try { if (key) storage?.setItem(key, JSON.stringify(normalizeNotificationPreferences(value))); } catch { /* Storage unavailable. */ }
}

export function shouldNotifyChatMessage(mode: NotificationMode, body: unknown, profileId: string | null): boolean {
  if (mode === "off") return false;
  if (mode !== "mentions") return true;
  if (!profileId || typeof body !== "string") return false;
  const tokens = body.matchAll(/@\[([^\]\r\n]+)\]\(([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/gi);
  return Array.from(tokens).some(token => token[2].toLowerCase() === profileId.toLowerCase());
}
