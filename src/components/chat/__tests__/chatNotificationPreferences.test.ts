import { describe, expect, it } from "vitest";
import { normalizeNotificationPreferences, notificationPreferencesKey, readNotificationPreferences, shouldNotifyChatMessage, writeNotificationPreferences } from "../chatNotificationPreferences";

const player = "1d47d1cb-6201-4e5d-96e3-d02fcbf3d334";
const other = "d5486611-88bf-4e74-a04a-4e5b7018f677";

describe("chat notification preferences", () => {
  it("uses badges by default and preserves the legacy World preference", () => {
    expect(normalizeNotificationPreferences(null)).toEqual({ world: "badge", help: "badge", recruit: "badge", band: "badge" });
    expect(normalizeNotificationPreferences(null, "auto").world).toBe("auto");
    expect(normalizeNotificationPreferences(null, "off").world).toBe("off");
  });
  it("validates room-specific modes", () => {
    expect(normalizeNotificationPreferences({ world: "mentions", help: "off", recruit: "auto", band: "invalid" })).toEqual({ world: "mentions", help: "off", recruit: "badge", band: "badge" });
  });
  it("matches structured mentions by exact profile ID rather than display name", () => {
    expect(shouldNotifyChatMessage("mentions", `Hey @[Rock Star](${player})!`, player)).toBe(true);
    expect(shouldNotifyChatMessage("mentions", `@[Someone](${other}) @[Rock Star](${player.toUpperCase()})`, player)).toBe(true);
    expect(shouldNotifyChatMessage("mentions", `@[Rock Star](${other})`, player)).toBe(false);
    expect(shouldNotifyChatMessage("mentions", "@Rock Star", player)).toBe(false);
    expect(shouldNotifyChatMessage("mentions", player, player)).toBe(false);
    expect(shouldNotifyChatMessage("mentions", undefined, player)).toBe(false);
    expect(shouldNotifyChatMessage("mentions", `@[Rock Star](${player})`, null)).toBe(false);
  });
  it("suppresses muted notifications including mentions", () => {
    expect(shouldNotifyChatMessage("off", `@[Rock Star](${player})`, player)).toBe(false);
    expect(shouldNotifyChatMessage("badge", "", player)).toBe(true);
    expect(shouldNotifyChatMessage("auto", "", player)).toBe(true);
  });
  it("isolates stored settings by account and character", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    values.set("rockmundo-world-chat-notifications", "auto");
    const a = notificationPreferencesKey("a", "one");
    const b = notificationPreferencesKey("a", "two");
    const c = notificationPreferencesKey("b", "one");
    const preferences = normalizeNotificationPreferences({ world: "off", band: "mentions" });
    writeNotificationPreferences(storage, a, preferences);
    writeNotificationPreferences(storage, null, preferences);
    expect(readNotificationPreferences(storage, a)).toEqual(preferences);
    expect(readNotificationPreferences(storage, b).world).toBe("auto");
    expect(readNotificationPreferences(storage, c).band).toBe("badge");
    expect(values.size).toBe(2);
  });
  it("handles malformed or unavailable storage", () => {
    const storage = { getItem: () => "{bad", setItem: () => { throw new Error("storage unavailable"); } };
    expect(readNotificationPreferences(storage, "key").world).toBe("badge");
    expect(() => writeNotificationPreferences(storage, "key", normalizeNotificationPreferences(null))).not.toThrow();
  });
});
