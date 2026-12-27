import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHAT_APPEARANCE, chatAppearanceKey, normalizeChatAppearance,
  readChatAppearance, writeChatAppearance,
} from "../chatAppearance";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe("chat appearance", () => {
  it("uses safe defaults for absent or invalid data", () => {
    expect(normalizeChatAppearance(null)).toEqual(DEFAULT_CHAT_APPEARANCE);
    expect(normalizeChatAppearance({ width: Infinity, height: "500", density: "unknown", fontSize: "huge", avatars: "false" })).toEqual(DEFAULT_CHAT_APPEARANCE);
  });

  it("clamps stored dimensions and preserves explicit boolean settings", () => {
    expect(normalizeChatAppearance({ width: 9999, height: -200, density: "compact", fontSize: "large", avatars: false, timestamps: false, channelColors: false, translucent: true }))
      .toEqual({ width: 760, height: 320, density: "compact", fontSize: "large", avatars: false, timestamps: false, channelColors: false, translucent: true });
  });

  it("isolates preferences across characters and accounts", () => {
    const storage = memoryStorage();
    const first = chatAppearanceKey("account-a", "character-a");
    const second = chatAppearanceKey("account-a", "character-b");
    const third = chatAppearanceKey("account-b", "character-a");
    const custom = normalizeChatAppearance({ width: 340, fontSize: "large", avatars: false });
    writeChatAppearance(storage, first, custom);
    expect(readChatAppearance(storage, first)).toEqual(custom);
    expect(readChatAppearance(storage, second)).toEqual(DEFAULT_CHAT_APPEARANCE);
    expect(readChatAppearance(storage, third)).toEqual(DEFAULT_CHAT_APPEARANCE);
    writeChatAppearance(storage, second, normalizeChatAppearance({ fontSize: "small" }));
    expect(readChatAppearance(storage, first)).toEqual(custom);
  });

  it("handles corrupt JSON and inaccessible storage", () => {
    const storage = memoryStorage();
    storage.setItem("corrupt", "{broken");
    expect(readChatAppearance(storage, "corrupt")).toEqual(DEFAULT_CHAT_APPEARANCE);
    const inaccessible = {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("denied"); },
    };
    expect(readChatAppearance(inaccessible, "key")).toEqual(DEFAULT_CHAT_APPEARANCE);
    expect(() => writeChatAppearance(inaccessible, "key", normalizeChatAppearance(null))).not.toThrow();
    expect(readChatAppearance(undefined, null)).toEqual(DEFAULT_CHAT_APPEARANCE);
  });

  it("does not persist unscoped anonymous settings", () => {
    const storage = memoryStorage();
    writeChatAppearance(storage, null, normalizeChatAppearance({ avatars: false }));
    expect(readChatAppearance(storage, null)).toEqual(DEFAULT_CHAT_APPEARANCE);
    expect(storage.getItem("null")).toBeNull();
  });
});
