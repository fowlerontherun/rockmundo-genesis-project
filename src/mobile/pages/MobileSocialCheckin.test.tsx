import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileSocialCheckin from "./MobileSocialCheckin";

const mock = vi.hoisted(() => ({
  profileId: "player-a" as string | null,
  profileLoading: false,
  profileError: null as Error | null,
  friendsLoading: false,
  friendsError: null as Error | null,
  friendships: [] as Array<{
    friendship: { id: string; status: string };
    isRequester: boolean;
    otherProfile: { id: string; display_name: string; username: string; avatar_url: string | null } | null;
  }>,
  invitesLoading: false,
  invitesError: false,
  invites: [] as Array<{ id: string; kind: "jam"; status: string; created_at: string; scheduled_at: string | null }>,
  unread: 0,
  interactions: [] as Array<{ id: string; action_type: string; xp_awarded: number; created_at: string; other_profile_id: string; other_display_name: string; other_username: string }>,
  accept: vi.fn(), decline: vi.fn(), refresh: vi.fn(),
}));

vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: mock.profileId, isLoading: mock.profileLoading, error: mock.profileError }) }));
vi.mock("@/features/relationships/hooks/useFriendships", () => ({ useFriendships: () => ({
  friendships: mock.friendships, loading: mock.friendsLoading, error: mock.friendsError,
  refresh: mock.refresh, acceptRequest: mock.accept, declineRequest: mock.decline,
}) }));
vi.mock("@/hooks/useSocialInvites", () => ({
  useIncomingInvites: () => ({ data: mock.invites, isLoading: mock.invitesLoading, isError: mock.invitesError, refetch: vi.fn() }),
  useInviteRealtime: vi.fn(), INVITE_KIND_LABELS: { jam: "Jam Session" },
}));
vi.mock("@/hooks/useDirectMessages", () => ({ useUnreadDirectMessageCount: () => ({ data: mock.unread, isLoading: false, isError: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/useRelationshipFeed", () => ({ useRelationshipFeed: () => ({ data: mock.interactions, isLoading: false, isError: false, refetch: vi.fn() }) }));

const friend = (id: string, status: string, isRequester = false) => ({
  friendship: { id: `connection-${id}`, status }, isRequester,
  otherProfile: { id, display_name: `Artist ${id}`, username: `artist-${id}`, avatar_url: null },
});

describe("social companion check-in", () => {
  beforeEach(() => {
    mock.profileId = "player-a"; mock.profileLoading = false; mock.profileError = null;
    mock.friendsLoading = false; mock.friendsError = null; mock.friendships = [];
    mock.invitesLoading = false; mock.invitesError = false; mock.invites = [];
    mock.unread = 0; mock.interactions = [];
    mock.accept.mockReset().mockResolvedValue(undefined);
    mock.decline.mockReset().mockResolvedValue(undefined);
    mock.refresh.mockReset();
  });

  it("offers one-tap direct messages for accepted friends and responds to incoming requests", async () => {
    mock.friendships = [friend("a", "accepted"), friend("b", "pending"), friend("c", "pending", true)];
    mock.unread = 2;
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile/social-checkin"]}><Routes>
      <Route path="/mobile/social-checkin" element={<MobileSocialCheckin />} />
      <Route path="/mobile/conversation/:friendProfileId" element={<div>DM thread opened</div>} />
    </Routes></MemoryRouter>);
    expect(screen.getByText("2 unread")).toBeInTheDocument();
    expect(screen.getByText("Artist b wants to be friends")).toBeInTheDocument();
    expect(screen.queryByText("Artist c wants to be friends")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Accept" }));
    expect(mock.accept).toHaveBeenCalledWith("connection-b");
    fireEvent.click(screen.getByRole("button", { name: /^Friends/ }));
    await user.click(screen.getByRole("button", { name: "Message Artist a" }));
    expect(screen.getByText("DM thread opened")).toBeInTheDocument();
  });

  it("shows pending invitations without accepting or booking them on mobile", () => {
    mock.invites = [{ id: "invite-a", kind: "jam", status: "pending", created_at: "2026-11-30T12:00:00Z", scheduled_at: null }];
    render(<MemoryRouter><MobileSocialCheckin /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /^Invitations/ }));
    expect(screen.getByText("Jam Session invitation")).toBeInTheDocument();
    expect(screen.getByText(/Accepting and scheduling stay in desktop Social/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /accept invitation|book jam/i })).not.toBeInTheDocument();
  });

  it("distinguishes a failed friendships load from an empty friend list", () => {
    mock.friendsError = new Error("network unavailable");
    render(<MemoryRouter><MobileSocialCheckin /></MemoryRouter>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Friends/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Friends could not be loaded");
    expect(screen.queryByText("No friends yet")).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Social summary" })).toHaveTextContent("Unavailable");
  });

  it("never renders stale social records without an active character", () => {
    mock.profileId = null;
    mock.friendships = [friend("old-character-friend", "accepted")];
    render(<MemoryRouter><MobileSocialCheckin /></MemoryRouter>);
    expect(screen.getByText("No active character")).toBeInTheDocument();
    expect(screen.queryByText("Artist old-character-friend")).not.toBeInTheDocument();
  });

  it("shows relationship XP activity as private shared interactions", () => {
    mock.friendships = [friend("a", "accepted")];
    mock.interactions = [{ id: "event-a", action_type: "jam", xp_awarded: 25, created_at: "2026-11-30T12:00:00Z", other_profile_id: "a", other_display_name: "Artist a", other_username: "artist-a" }];
    render(<MemoryRouter><MobileSocialCheckin /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /^Activity/ }));
    expect(screen.getByText("jam · Artist a")).toBeInTheDocument();
    expect(screen.getByText("+25 XP")).toBeInTheDocument();
    expect(screen.getByText(/not a public friends feed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Message" })).toBeInTheDocument();
  });
});
