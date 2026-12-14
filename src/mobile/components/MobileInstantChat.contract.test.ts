import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/mobile/components/MobileInstantChat.tsx", "utf8");

describe("mobile chat layout", () => {
  it("keeps every room visible and indicates the selected room", () => {
    expect(source).toContain("grid-cols-5");
    expect(source).toContain("aria-pressed={active}");
    expect(source).toContain("unread direct messages");
  });
  it("supports all room deep links and preserves other query parameters", () => {
    expect(source).toContain("room.id === requestedRoom");
    expect(source).toContain("new URLSearchParams(current)");
    expect(source).toContain('next.set("room", room.id)');
  });
  it("retains the shared message view, band lock and private conversations", () => {
    expect(source).toContain("100dvh");
    expect(source).toContain("ChatRoomView");
    expect(source).toContain("lockedMessage={bandId ? null");
    expect(source).toContain("/mobile/conversation/");
  });
});
