import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const fmRoom = readFileSync("src/components/fm/chat/ChatRoomView.tsx", "utf8");
const dashboardRoom = readFileSync("src/components/chat/RealtimeChatPanel.tsx", "utf8");

describe("World Chat starter entrypoints", () => {
  it("fills editable drafts in both chat experiences", () => {
    expect(fmRoom).toContain("shouldOfferWorldChatStarters(channelKey, lastMessageAt)");
    expect(dashboardRoom).toContain("shouldOfferWorldChatStarters(channelKey, lastMessageAt)");
    expect(fmRoom).toContain("onClick={() => setDraft(prompt)}");
    expect(dashboardRoom).toContain("onClick={() => setMessage(prompt)}");
  });

  it("keeps chat posting behind the player's explicit Send action", () => {
    expect(fmRoom).toContain("onClick={() => void handleSend()}");
    expect(dashboardRoom).toContain("<Button onClick={sendMessage}");
    expect(fmRoom).not.toContain("onClick={() => void sendMessage(prompt)}");
    expect(dashboardRoom).not.toContain("onClick={() => sendMessage(prompt)}");
  });
});
