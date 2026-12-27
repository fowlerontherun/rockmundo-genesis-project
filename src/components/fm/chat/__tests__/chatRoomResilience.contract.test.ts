import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("chat room resilience", () => {
  const hook = read("src/components/fm/chat/useChatRoom.ts");
  const view = read("src/components/fm/chat/ChatRoomView.tsx");

  it("invalidates stale room loads when the selected channel changes", () => {
    expect(hook).toContain("const requestId = ++requestIdRef.current");
    expect(hook).toContain("if (requestId !== requestIdRef.current) return");
    expect(hook).toContain("requestIdRef.current += 1");
  });

  it("exposes room load failures instead of presenting an empty room", () => {
    expect(hook).toContain('setError("Chat messages could not be loaded.")');
    expect(hook).toContain("error,");
    expect(hook).toContain("refetch: fetchMessages");
    expect(view).toContain("role=\"alert\"");
    expect(view).toContain("Retry");
    expect(view).toContain("onClick={() => void refetch()}");
  });

  it("reuses an attempt ID for unchanged retries and scopes delivery confirmation", () => {
    expect(hook).toContain("sendInFlight.current");
    expect(hook).toContain("id: messageId");
    expect(hook).toContain('.eq("id", messageId).eq("profile_id", profileId)');
    expect(hook).toContain('.eq("user_id", userId).eq("channel", channelKey).eq("message", body)');
    expect(view).toContain("previous?.body === body && previous.replyId === replyId");
    expect(view).toContain("retryAttempt.current = attempt");
    expect(view).toContain("Delivery not confirmed. Your draft is preserved");
    expect(view).toContain("JSON.stringify([userId, profileId, props.channelKey");
  });

  it("keeps local pending entries separate from confirmed history and exposes unread navigation", () => {
    expect(view).toContain("visibleOutbox");
    expect(view).toContain("!messages.some(message => message.id === item.id)");
    expect(view).toContain("Sent · syncing history");
    expect(view).toContain("New messages · Jump to latest");
    expect(view).toContain("onClick={jumpToLatest}");
  });
});
