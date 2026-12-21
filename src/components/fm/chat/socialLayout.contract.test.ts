import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const room = readFileSync("src/components/fm/chat/ChatRoomView.tsx", "utf8");
const hook = readFileSync("src/components/fm/chat/useChatRoom.ts", "utf8");
const panel = readFileSync("src/components/chat/RealtimeChatPanel.tsx", "utf8");

describe("social chat layout contracts", () => {
  it("hydrates portraits and links only explicit character identities", () => {
    for (const loader of [hook, panel]) {
      expect(loader).toContain('select("id,display_name,username,avatar_url")');
      expect(loader).not.toMatch(/\.in\(["']user_id["']/);
      expect(loader).toContain('row.profile_id ? getChatIdentity(cache, "p:" + row.profile_id) : undefined');
    }
    for (const view of [room, panel]) {
      expect(view).toContain("AvatarImage");
      expect(view).toContain("AvatarFallback");
      expect(view).toContain("msg.profile_id ?");
      expect(view).toContain("/player/");
    }
  });
  it("loads the newest dashboard history and restores chronological order", () => {
    expect(panel).toContain(".order('created_at', { ascending: false })");
    expect(panel).toContain(".order('id', { ascending: false })");
    expect(panel).toContain(".slice().reverse()");
  });
  it("retains grouping, date separators and per-message room reporting", () => {
    for (const view of [room, panel]) {
      expect(view).toContain("const grouped");
      expect(view).toContain("const newDay");
    }
    expect(room).toContain("targetId={msg.id}");
  });
});
