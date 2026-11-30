import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import MobileConversation from "./MobileConversation";

const friendId = "123e4567-e89b-12d3-a456-426614174000";
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "current" }) }));
vi.mock("@/features/relationships/hooks/useFriendships", () => ({ useFriendships: () => ({
  loading: false,
  friendships: [{ friendship: { status: "accepted" }, otherProfile: { id: friendId, display_name: "Guitar Friend" } }],
}) }));
vi.mock("@/features/social-hub/components/DirectMessageThread", () => ({
  DirectMessageThread: ({ otherProfileId, otherDisplayName }: { otherProfileId: string; otherDisplayName: string }) =>
    <div>{otherDisplayName}: {otherProfileId}</div>,
}));

describe("dedicated mobile friend conversations", () => {
  it("opens the shared, character-scoped direct-message thread", () => {
    render(<MemoryRouter initialEntries={[`/mobile/conversation/${friendId}`]}><Routes>
      <Route path="/mobile/conversation/:friendProfileId" element={<MobileConversation />} />
    </Routes></MemoryRouter>);
    expect(screen.getByText(`Guitar Friend: ${friendId}`)).toBeInTheDocument();
  });

  it("does not open an arbitrary non-friend conversation", () => {
    render(<MemoryRouter initialEntries={["/mobile/conversation/not-a-friend"]}><Routes>
      <Route path="/mobile/conversation/:friendProfileId" element={<MobileConversation />} />
    </Routes></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("not available to your current character");
  });
});
