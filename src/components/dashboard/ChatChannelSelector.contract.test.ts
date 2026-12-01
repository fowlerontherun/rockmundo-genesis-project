import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dashboard = readFileSync("src/components/dashboard/ChatChannelSelector.tsx", "utf8");
const panel = readFileSync("src/components/chat/RealtimeChatPanel.tsx", "utf8");
const mobile = readFileSync("src/mobile/components/MobileInstantChat.tsx", "utf8");
const dock = readFileSync("src/components/fm/chat/FMChatDock.tsx", "utf8");

describe("shared public chat channels", () => {
  it("defaults the dashboard and standalone panel to the canonical world room", () => {
    expect(dashboard).toContain('useState<string>("world")');
    expect(panel).toContain("channelKey = 'world'");
    expect(dashboard).toContain('{ key: "world", label: "World"');
    expect(dashboard).not.toContain('key: "general"');
  });

  it("uses the same help and recruiting channel keys as mobile and the FM dock", () => {
    expect(dashboard).toContain('{ key: "help", label: "Help"');
    expect(dashboard).toContain('{ key: "recruit", label: "Find a band"');
    expect(dashboard).not.toContain('key: "support"');
    expect(dashboard).not.toContain('key: "newbies"');
    for (const key of ["world", "help", "recruit"]) {
      expect(mobile).toContain(`channelKey="${key}"`);
    }
    expect(dock).toContain('type RoomId = "world" | "help" | "recruit"');
  });
});
