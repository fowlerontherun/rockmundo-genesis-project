import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { ChatRoomView } from "../ChatRoomView";
import type { ChatRoomMessage } from "../useChatRoom";

const room = vi.hoisted(() => ({
  messages: [] as ChatRoomMessage[],
  sendMessage: vi.fn().mockResolvedValue(false),
}));
vi.mock("../useChatRoom", () => ({ useChatRoom: () => room }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "u", profileId: "p" }) }));
vi.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ language: "en" }) }));
vi.mock("@/components/chat/chatHistory", () => ({ useChatFollowBottom: () => ({ isFollowing: true, jumpToLatest: vi.fn() }) }));
vi.mock("@/components/chat/ChatPlayerMenu", () => ({ ChatPlayerMenu: () => null }));
vi.mock("@/components/chat/ChatPlayerSafety", () => ({ ChatPlayerSafety: () => null }));
vi.mock("@/features/social-safety/components/ReportSocialTargetDialog", () => ({ ReportSocialTargetDialog: () => null }));
vi.mock("@/components/chat/ChatRecruitmentShare", () => ({ ChatRecruitmentCards: () => null, useChatRecruitmentPreviews: () => ({}) }));
vi.mock("@/components/chat/ChatAchievementShare", () => ({ ChatAchievementCards: () => null, useChatAchievementPreviews: () => ({}) }));
vi.mock("@/components/chat/ChatGigShare", () => ({ ChatGigCards: () => null, useChatGigPreviews: () => ({}) }));
vi.mock("@/components/chat/ChatReleaseShare", () => ({ ChatReleaseCards: () => null, useChatReleasePreviews: () => ({}) }));
vi.mock("@/components/chat/ChatFestivalShare", () => ({ ChatFestivalCards: () => null, ChatShareMenu: () => null }));
vi.mock("@/components/chat/ChatMentionSuggestions", () => ({ ChatMentionSuggestions: () => null, displayChatMentions: String }));
vi.mock("@/components/chat/ChatReactions", () => ({ ChatReactions: () => null, useChatReactions: () => ({}) }));

beforeEach(() => {
  room.messages = [];
  room.sendMessage.mockClear();
});

const view = () => <MemoryRouter><ChatRoomView channelKey="help" /></MemoryRouter>;

it.each(["", "new draft"])("reconciles a delayed receipt while preserving %s", async (next) => {
  const { rerender } = render(view());
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "hello" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByRole("alert");
  const receipt = { id: room.sendMessage.mock.calls[0][2], user_id: "u", profile_id: "p", channel: "help",
    message: "hello", created_at: "2026-01-01T00:00:00Z", displayName: "Lee" };
  room.messages = [{ ...receipt, profile_id: "sibling" }];
  rerender(view());
  expect(input).toHaveValue("hello");
  expect(screen.getByRole("alert")).toBeVisible();
  if (next) fireEvent.change(input, { target: { value: next } });
  room.messages = [receipt];
  rerender(view());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(input).toHaveValue(next);
  expect(room.sendMessage).toHaveBeenCalledTimes(1);
});
