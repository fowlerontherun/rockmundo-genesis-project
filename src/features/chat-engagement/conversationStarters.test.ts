import { describe, expect, it } from "vitest";
import { WORLD_CHAT_STARTERS, shouldOfferWorldChatStarters } from "./conversationStarters";

const NOW = Date.UTC(2026, 11, 1, 14, 0, 0);
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

describe("optional World Chat conversation starters", () => {
  it("offers questions only in the shared World Chat room", () => {
    expect(shouldOfferWorldChatStarters("world", null, NOW)).toBe(true);
    for (const room of ["help", "recruit", "vip", "general", "band:123"]) {
      expect(shouldOfferWorldChatStarters(room, null, NOW)).toBe(false);
    }
    expect(shouldOfferWorldChatStarters(null, null, NOW)).toBe(false);
  });

  it("does not interrupt recent activity", () => {
    expect(shouldOfferWorldChatStarters("world", daysAgo(6), NOW)).toBe(false);
    expect(shouldOfferWorldChatStarters("world", daysAgo(7), NOW)).toBe(true);
    expect(shouldOfferWorldChatStarters("world", daysAgo(8), NOW)).toBe(true);
    expect(shouldOfferWorldChatStarters("world", "bad timestamp", NOW)).toBe(false);
    expect(shouldOfferWorldChatStarters("world", daysAgo(-1), NOW)).toBe(false);
  });

  it("offers short music-related conversation drafts", () => {
    expect(WORLD_CHAT_STARTERS).toHaveLength(3);
    expect(WORLD_CHAT_STARTERS.every((prompt) => prompt.length <= 100)).toBe(true);
  });
});
