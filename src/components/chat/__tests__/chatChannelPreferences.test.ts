import { describe, expect, it } from "vitest";
import { CHAT_CHANNEL_IDS, normalizeChannelShortcuts, channelShortcutsKey, readChannelShortcuts, writeChannelShortcuts, visibleChannelShortcuts } from "../chatChannelPreferences";

describe("chat channel shortcuts", () => {
  it("keeps all existing channels by default", () => {
    expect(normalizeChannelShortcuts(null)).toEqual(CHAT_CHANNEL_IDS);
    expect(normalizeChannelShortcuts({})).toEqual(CHAT_CHANNEL_IDS);
  });
  it("ignores unknown IDs and duplicates and always keeps World and Friends", () => {
    expect(normalizeChannelShortcuts(["city", "city", "invalid", 42])).toEqual(["world", "city", "friends"]);
    expect(normalizeChannelShortcuts([])).toEqual(["world", "friends"]);
  });
  it("shows an unpinned channel temporarily when opened", () => {
    expect(visibleChannelShortcuts(["world", "friends"], "nightclub")).toEqual(["world", "nightclub", "friends"]);
    expect(visibleChannelShortcuts(["world", "friends"], "world")).toEqual(["world", "friends"]);
  });
  it("isolates preferences by account and character and ignores anonymous writes", () => {
    const data = new Map<string, string>();
    const storage = {getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => {data.set(key, value);}};
    const first = channelShortcutsKey("user-a", "character-a");
    const second = channelShortcutsKey("user-a", "character-b");
    const third = channelShortcutsKey("user-b", "character-a");
    writeChannelShortcuts(storage, first, ["city"]);
    writeChannelShortcuts(storage, null, ["help"]);
    expect(readChannelShortcuts(storage, first)).toEqual(["world", "city", "friends"]);
    expect(readChannelShortcuts(storage, second)).toEqual(CHAT_CHANNEL_IDS);
    expect(readChannelShortcuts(storage, third)).toEqual(CHAT_CHANNEL_IDS);
    expect(data.size).toBe(1);
  });
  it("recovers from corrupt and unavailable storage", () => {
    const storage = {getItem: () => "{broken", setItem: () => {throw new Error("storage full");}};
    expect(readChannelShortcuts(storage, "key")).toEqual(CHAT_CHANNEL_IDS);
    expect(() => writeChannelShortcuts(storage, "key", ["world"])).not.toThrow();
    expect(readChannelShortcuts(undefined, "key")).toEqual(CHAT_CHANNEL_IDS);
  });
});
