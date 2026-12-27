import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseChatCommand } from "../chatCommands";

const read = (path: string) => readFileSync(path, "utf8");
const city = read("src/components/chat/CityChatChannel.tsx");
const room = read("src/features/roleplay/RoomChat.tsx");
const desktop = read("src/components/fm/chat/FMChatDock.tsx");
const mobile = read("src/mobile/components/MobileInstantChat.tsx");

describe("city chat integration", () => {
  it("opens the current city from both chat workspaces", () => {
    expect(parseChatCommand("/city")).toBe("city");
    for (const shell of [desktop, mobile]) {
      expect(shell).toContain('id: "city" as RoomId');
      expect(shell).toContain('activeRoom === "city" && <CityChatChannel />');
    }
  });

  it("derives the city from the owned active character and refreshes location", () => {
    expect(city).toContain('queryKey: ["chat-current-city", userId, profileId]');
    expect(city).toContain('.eq("id", profileId).eq("user_id", userId)');
    expect(city).toContain("refetchInterval: 10000");
    expect(city).toContain("if (city.isError)");
    expect(city).toContain('JSON.stringify([userId, profileId, roomKey])');
  });

  it("uses server authorization and the existing guarded room write API", () => {
    expect(room).toContain('rpc("social_active_room_access", { p_room: roomKey })');
    expect(room).toContain("!access.isError && access.data === true");
    expect(room).toContain("enabled: Boolean(profileId && canAccess)");
    expect(room).toContain('rpc("post_social_room_message"');
    expect(room).toContain("sendInFlight.current");
    expect(room).toContain("!canAccess");
    expect(room).toContain('["social-room", profileId, roomKey, userId]');
  });

  it("retains room safety and roleplay features", () => {
    expect(room).toContain('rpc("report_social_room_message"');
    expect(room).toContain('rpc("perform_social_interaction"');
    expect(room).toContain("blockPlayer(row.profile_id)");
    expect(room).toContain("Jump to latest");
  });
});
