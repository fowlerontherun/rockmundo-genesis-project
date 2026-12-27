import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { availableNightclubRooms } from "../NightclubChatChannel";
import { parseChatCommand } from "../chatCommands";

const now = Date.parse("2026-12-27T19:00:00Z");
const clubs = [{ id: "a", name: "Club A" }, { id: "b", name: "Club B" }];
describe("nightclub chat rooms", () => {
  it("lists only valid, active sessions in the supplied city club directory", () => {
    expect(availableNightclubRooms([
      { club_id: "a", expires_at: "2026-12-27T19:30:00Z" },
      { club_id: "b", expires_at: "2026-12-27T18:59:00Z" },
      { club_id: "other-city", expires_at: null },
      { club_id: "a", expires_at: null },
    ], clubs, now)).toEqual([{ id: "a", name: "Club A", expiresAt: "2026-12-27T19:30:00Z" }]);
  });
  it("rejects expired or malformed times and accepts legacy nonexpiring attendance", () => {
    expect(availableNightclubRooms([{ club_id: "a", expires_at: "invalid" }, { club_id: "b", expires_at: null }], clubs, now)).toEqual([{ id: "b", name: "Club B", expiresAt: null }]);
  });
  it("exposes /club without posting it as a message", () => {
    expect(parseChatCommand("/club")).toBe("nightclub");
    expect(parseChatCommand("/club hello")).toBeNull();
  });
  it("scopes discovery to the owned character and uses the existing authorized room", () => {
    const source = readFileSync("src/components/chat/NightclubChatChannel.tsx", "utf8");
    expect(source).toContain('.eq("id", profileId).eq("user_id", userId)');
    expect(source).toContain('.eq("profile_id", profileId)');
    expect(source).toContain('.eq("city_id", profile.current_city_id)');
    expect(source).toContain('const roomKey = `club:${selected.id}`');
    expect(source).not.toMatch(/\.upsert\(|\.insert\(|useEnterClub/);
    for (const path of ["src/components/fm/chat/FMChatDock.tsx", "src/mobile/components/MobileInstantChat.tsx"]) {
      expect(readFileSync(path, "utf8")).toContain('activeRoom === "nightclub" && <NightclubChatChannel />');
    }
  });
});
