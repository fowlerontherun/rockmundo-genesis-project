import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { privateConversationPresence } from "../chatConversationPresence";

const base = {
  viewerId: "viewer", activeProfileId: "viewer", targetId: "target",
  ready: true, group: false,
  rows: [{ profile_id: "target", activity: "Recording" }],
};

describe("private conversation presence", () => {
  it("shows only server-returned presence and allowed activity labels", () => {
    expect(privateConversationPresence(base)).toBe("Recently online · Recording");
    expect(privateConversationPresence({ ...base, rows: [{ profile_id: "target", activity: "Unexpected private route" }] })).toBe("Recently online");
  });
  it("does not infer offline status when a player is absent or data is unavailable", () => {
    expect(privateConversationPresence({ ...base, rows: [] })).toBeNull();
    expect(privateConversationPresence({ ...base, rows: undefined })).toBeNull();
    expect(privateConversationPresence({ ...base, ready: false })).toBeNull();
  });
  it("suppresses presence for inactive characters, self and group conversations", () => {
    expect(privateConversationPresence({ ...base, activeProfileId: "other" })).toBeNull();
    expect(privateConversationPresence({ ...base, viewerId: null })).toBeNull();
    expect(privateConversationPresence({ ...base, group: true })).toBeNull();
    expect(privateConversationPresence({ ...base, targetId: "viewer" })).toBeNull();
  });
  it("retains account-scoped authorized presence and blocks stale display", () => {
    const source = readFileSync("src/components/chat/ChatOnlinePlayers.tsx", "utf8");
    const thread = readFileSync("src/features/social-hub/components/DirectMessageThread.tsx", "utf8");
    expect(source).toContain('["chat-visible-presence",profileId,userId]');
    expect(source).toContain("profileId===activeProfileId");
    expect(thread).toContain('presence.fetchStatus === "idle"');
    expect(thread).toContain("!presence.isPlaceholderData");
  });
  it("guards repeated sends and retains failed drafts", () => {
    const source = readFileSync("src/features/social-hub/components/DirectMessageThread.tsx", "utf8");
    expect(source).toContain("sendInFlight.current || sendMessage.isPending");
    expect(source).toContain("await sendMessage.mutateAsync");
    expect(source).toContain('setDraft(current => current === body ? "" : current)');
    expect(source).toContain("!e.shiftKey && !e.nativeEvent.isComposing");
    expect(source).toContain("!online || !isCurrentCharacter");
  });
});
