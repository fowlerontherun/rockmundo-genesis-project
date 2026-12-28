import { describe, expect, it } from "vitest";
import { advanceChatMarker, chatReadMarkerKey, compareChatReadMarkers, firstUnreadMessage, readChatMarker } from "../chatReadMarkers";

const first = { id: "a", created_at: "2026-12-27T19:00:00.000001Z" };
const second = { id: "b", created_at: "2026-12-27T19:00:00.000002Z" };
const third = { id: "c", created_at: "2026-12-27T19:00:00.000002Z" };

function memoryStorage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}

describe("chat read markers", () => {
  it("compares microseconds, timezone offsets and equal-time IDs", () => {
    expect(compareChatReadMarkers(first, second)).toBeLessThan(0);
    expect(compareChatReadMarkers(second, third)).toBeLessThan(0);
    expect(compareChatReadMarkers(first, { ...first, created_at: "2026-12-27T20:00:00.000001+01:00" })).toBe(0);
  });
  it("never regresses a persisted cursor", () => {
    const storage = memoryStorage();
    advanceChatMarker(storage, "key", second);
    advanceChatMarker(storage, "key", first);
    expect(readChatMarker(storage, "key")).toEqual(second);
    advanceChatMarker(storage, "key", third);
    expect(readChatMarker(storage, "key")).toEqual(third);
  });
  it("isolates accounts, characters and actual band rooms", () => {
    const storage = memoryStorage();
    const key = chatReadMarkerKey("user", "character", "band:one");
    advanceChatMarker(storage, key, first);
    for (const other of [chatReadMarkerKey("other", "character", "band:one"), chatReadMarkerKey("user", "other", "band:one"), chatReadMarkerKey("user", "character", "band:two")]) expect(readChatMarker(storage, other)).toBeNull();
    expect(readChatMarker(storage, key)).toEqual(first);
  });
  it("finds the first newer non-self message only within loaded history", () => {
    expect(firstUnreadMessage([first, second, third], first, row => row.id === second.id)).toEqual(third);
    expect(firstUnreadMessage([first], first, () => false)).toBeUndefined();
    expect(firstUnreadMessage([first, second], null, () => false)).toBeUndefined();
  });
  it("does not trust corrupt storage or invalid timestamps", () => {
    const storage = memoryStorage();
    storage.setItem("key", "{broken");
    expect(readChatMarker(storage, "key")).toBeNull();
    advanceChatMarker(storage, "key", { id: "bad", created_at: "invalid" });
    expect(readChatMarker(storage, "key")).toBeNull();
    expect(() => advanceChatMarker(undefined, "key", first)).not.toThrow();
  });
});
