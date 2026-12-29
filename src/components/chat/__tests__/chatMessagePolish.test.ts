import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CHAT_COMPOSER_EMOJI, insertChatEmoji } from "../chatComposerEmoji";

describe("chat message polish", () => {
  it("inserts at the caret and accounts for UTF-16 length", () => {
    expect(insertChatEmoji("rock music", "🎸", 4, 4, 500)).toEqual({value:"rock🎸 music",caret:6});
  });
  it("replaces selections without dropping surrounding text", () => {
    expect(insertChatEmoji("play bass now", "🎸", 5, 9, 500)).toEqual({value:"play 🎸 now",caret:7});
  });
  it("enforces the same message length limit as the composer", () => {
    expect(insertChatEmoji("a".repeat(499), "🎸", 499, 499, 500)).toBeNull();
    expect(insertChatEmoji("a".repeat(500), "🎸", 498, 500, 500)?.value.length).toBe(500);
  });
  it("includes music emoji with accessible unique names", () => {
    expect(CHAT_COMPOSER_EMOJI.some(([emoji]) => emoji === "🎸")).toBe(true);
    expect(new Set(CHAT_COMPOSER_EMOJI.map(([,name]) => name)).size).toBe(CHAT_COMPOSER_EMOJI.length);
  });
  it("keeps safety and content-level reports in both conversation types", () => {
    const room=readFileSync("src/components/fm/chat/ChatRoomView.tsx","utf8");
    const dm=readFileSync("src/features/social-hub/components/DirectMessageThread.tsx","utf8");
    for(const source of [room,dm]) {
      expect(source).toContain("<ChatMessageActions");
      expect(source).toContain("<ChatPlayerSafety");
      expect(source).toContain("<ReportSocialTargetDialog");
      expect(source).toContain("<ChatComposerEmoji");
      expect(source).toContain("setActionMessageId");
    }
    expect(room).toContain('targetType="chat_message"');
    expect(dm).toContain('targetType="direct_message"');
  });
});
