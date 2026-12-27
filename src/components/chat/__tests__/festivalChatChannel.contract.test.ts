import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseChatCommand } from "../chatCommands";
const read = (path: string) => readFileSync(path, "utf8");
const channel = read("src/components/chat/FestivalChatChannel.tsx");
const room = read("src/features/roleplay/RoomChat.tsx");
const candidate = read("supabase/reconciliation/festival/festival_chat_room_access.candidate.sql");

describe("festival chat foundation", () => {
  it("routes the local command and all three chat entry points", () => {
    expect(parseChatCommand("/festival")).toBe("festival");
    for (const file of ["src/components/fm/chat/FMChatDock.tsx", "src/mobile/components/MobileInstantChat.tsx"]) {
      expect(read(file)).toContain('activeRoom === "festival" && <FestivalChatChannel />');
    }
    expect(read("src/features/festival-company/attendance/FestivalModeShell.tsx")).toContain("<FestivalChatChannel editionId={attendance.festivalEditionId}");
  });
  it("selects active attendance by edition, not by festival name or legacy presence", () => {
    expect(channel).toContain("useMyFestivalAttendance");
    expect(channel).toContain('row.status === "attending"');
    expect(channel).toContain('row.festivalEditionId === editionId');
    expect(channel).toContain('const roomKey = `festival:${selected.festivalEditionId}`');
    expect(channel).toContain("JSON.stringify([userId, profileId, roomKey])");
  });
  it("fails closed on room authorization and disables roleplay interactions", () => {
    expect(room).toContain('rpc("social_active_room_access", { p_room: roomKey })');
    expect(room).toContain("!access.isError && access.data === true");
    expect(room).toContain("enabled: Boolean(profileId && canAccess)");
    expect(room).toContain("!readOnly && !textOnly && INTERACTIONS.map");
    expect(channel).toContain("embedded textOnly");
  });
  it("keeps the candidate tied to current character, used admission and active event window", () => {
    for (const rule of ["p.id=public.current_profile_id()", "p.user_id=auth.uid()", "a.status='attending'", "t.status='used'", "t.holder_profile_id=p.id", "plan.festival_edition_id=e.id", "p.current_city_id=e.city_id", "BETWEEN e.starts_on AND e.ends_on", "festival_room_text_only"]) expect(candidate).toContain(rule);
  });
});
