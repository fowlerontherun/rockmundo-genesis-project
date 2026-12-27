export type ChatAppearance = {
  width: number;
  height: number;
  density: "compact" | "comfortable";
  fontSize: "small" | "normal" | "large";
  avatars: boolean;
  timestamps: boolean;
  channelColors: boolean;
  translucent: boolean;
};

export const DEFAULT_CHAT_APPEARANCE: Readonly<ChatAppearance> = Object.freeze({
  width: 460, height: 480, density: "comfortable", fontSize: "normal",
  avatars: true, timestamps: true, channelColors: true, translucent: false,
});

export const CHAT_WIDTH = { min: 320, max: 760, step: 20 };
export const CHAT_HEIGHT = { min: 320, max: 700, step: 20 };

function dimension(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.min(max, Math.max(min, value))) : fallback;
}

export function normalizeChatAppearance(value: unknown): ChatAppearance {
  const input = value && typeof value === "object" ? value as Partial<ChatAppearance> : {};
  return {
    width: dimension(input.width, DEFAULT_CHAT_APPEARANCE.width, CHAT_WIDTH.min, CHAT_WIDTH.max),
    height: dimension(input.height, DEFAULT_CHAT_APPEARANCE.height, CHAT_HEIGHT.min, CHAT_HEIGHT.max),
    density: input.density === "compact" ? "compact" : "comfortable",
    fontSize: input.fontSize === "small" || input.fontSize === "large" ? input.fontSize : "normal",
    avatars: typeof input.avatars === "boolean" ? input.avatars : true,
    timestamps: typeof input.timestamps === "boolean" ? input.timestamps : true,
    channelColors: typeof input.channelColors === "boolean" ? input.channelColors : true,
    translucent: input.translucent === true,
  };
}

export function chatAppearanceKey(userId: string, profileId: string) {
  return "rockmundo-chat-appearance:v1:" + JSON.stringify([userId, profileId]);
}

type ChatStorage = Pick<Storage, "getItem" | "setItem">;

export function readChatAppearance(storage: ChatStorage | undefined, key: string | null): ChatAppearance {
  try {
    const stored = key && storage ? storage.getItem(key) : null;
    return normalizeChatAppearance(stored ? JSON.parse(stored) : null);
  } catch {
    return normalizeChatAppearance(null);
  }
}

export function writeChatAppearance(storage: ChatStorage | undefined, key: string | null, value: ChatAppearance) {
  try {
    if (key && storage) storage.setItem(key, JSON.stringify(normalizeChatAppearance(value)));
  } catch { /* Private mode, unavailable or full storage: keep the in-memory preference. */ }
}

export const CHAT_TEXT_CLASS: Record<ChatAppearance["fontSize"], string> = {
  small: "text-xs", normal: "text-sm", large: "text-base",
};

export const CHAT_CHANNEL_COLOR: Record<string, string> = {
  world: "text-sky-400", help: "text-amber-400", recruit: "text-emerald-400",
  city: "text-cyan-400", nightclub: "text-fuchsia-400", festival: "text-orange-400", band: "text-violet-400", friends: "text-pink-400",
};
