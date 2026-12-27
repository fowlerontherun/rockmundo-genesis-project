import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const menu = read("src/components/chat/ChatPlayerMenu.tsx");
const room = read("src/components/fm/chat/ChatRoomView.tsx");
const desktop = read("src/components/fm/chat/FMChatDock.tsx");
const mobile = read("src/mobile/components/MobileInstantChat.tsx");

describe("chat player actions", () => {
  it("loads permission and connection checks only when a player menu is open", () => {
    expect(menu).toContain("{open && <PlayerActions");
    expect(menu).toContain("usePlayerConnection(player.profileId)");
    expect(menu).toContain("useSocialPermission(player.profileId)");
    expect(menu).toContain("!connection.isError && !permission.isError");
    expect(menu).toContain('"blocked_by_viewer", "viewer_blocked", "unavailable"');
  });

  it("keeps profile, friend and message actions gated", () => {
    expect(menu).toContain("permission.data?.can_view_profile");
    expect(menu).toContain('state === "friends" && permission.data?.can_message && onMessage');
    expect(menu).toContain('state === "not_connected" && permission.data?.can_send_friend_request');
    expect(menu).toContain("!f.isRequester");
    expect(menu).toContain("friendships.acceptRequest(incoming.friendship.id)");
    expect(menu).toContain("profileId === player.profileId");
  });

  it("uses existing band invitation authority and explicit role selection", () => {
    expect(menu).toContain("permission.data?.can_invite_to_band");
    expect(menu).toContain("canShowBandInvite({");
    expect(menu).toContain("isSoloArtist: !!band.data.is_solo_artist");
    expect(menu).toContain("sendBandInvitation({ bandId, targetProfileId: player.profileId, instrumentRole: role })");
    expect(menu).toContain("inFlight.current");
  });

  it("exposes player names and avatars, routes messages correctly, and retains reporting", () => {
    expect(room).toContain("msg.profile_id && !mine");
    expect(room).toContain("<ChatPlayerMenu");
    expect(room).toContain("mentionToken(msg)");
    expect(room).toContain("next.length > 500");
    expect(room).toContain("ChatPlayerSafety");
    expect(room).toContain("targetId={msg.id}");
    expect(desktop).toContain("onMessagePlayer={openThread}");
    expect(mobile).toContain('onMessagePlayer={p=>navigate(`/mobile/conversation/${p.profileId}`)}');
  });
});
