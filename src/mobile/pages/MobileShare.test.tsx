import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileShare from "./MobileShare";

const mock = vi.hoisted(() => ({
  profileId: "character-a" as string | null,
  userId: "account-a" as string | null,
  profileLoading: false,
  profileError: null as Error | null,
  loading: false,
  error: false,
  share: vi.fn(),
  copy: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("@/hooks/useActiveProfile", () => ({
  useActiveProfile: () => ({ profileId: mock.profileId, userId: mock.userId, isLoading: mock.profileLoading, error: mock.profileError }),
}));
vi.mock("@/hooks/useAchievements", () => ({
  useAchievements: (id: string) => ({
    playerAchievements: id === "character-a" ? [
      { achievement_id: "recent", unlocked_at: "2026-12-01T10:00:00Z", achievement: { name: "First Gig", is_hidden: false }, progress: { private: "do not share" } },
      { achievement_id: "older", unlocked_at: "2026-11-30T10:00:00Z", achievement: { name: "Studio Star", is_hidden: false } },
      { achievement_id: "recent", unlocked_at: "2026-11-29T10:00:00Z", achievement: { name: "First Gig", is_hidden: false } },
      { achievement_id: "secret", unlocked_at: "2026-12-01T12:00:00Z", achievement: { name: "Secret Badge", is_hidden: true } },
      { achievement_id: "locked", unlocked_at: null, achievement: { name: "Not Earned", is_hidden: false } },
    ] : [],
    isLoadingPlayer: mock.loading, isPlayerError: mock.error, refetchPlayerAchievements: mock.refetch,
  }),
}));
vi.mock("@/features/shareable-moments/share", () => ({
  ROCKMUNDO_PUBLIC_ORIGIN: "https://rockmundo.uk", nativeShare: mock.share, copyText: mock.copy,
}));

function view() { return <MemoryRouter><MobileShare /></MemoryRouter>; }

describe("mobile earned achievement sharing", () => {
  beforeEach(() => {
    mock.profileId = "character-a"; mock.userId = "account-a"; mock.profileLoading = false; mock.profileError = null;
    mock.loading = false; mock.error = false;
    mock.share.mockReset().mockResolvedValue("cancelled");
    mock.copy.mockReset().mockResolvedValue(true);
    mock.refetch.mockReset();
  });

  it("offers only unique visible confirmed unlocks and never shares automatically", () => {
    render(view());
    expect(screen.getByRole("combobox", { name: "Choose a recent achievement" })).toHaveValue("recent");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.queryByRole("option", { name: "Secret Badge" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Not Earned" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message preview" })).toHaveValue("I unlocked “First Gig” in RockMundo, the music career game!\nhttps://rockmundo.uk");
    expect(mock.share).not.toHaveBeenCalled();
  });

  it("shares only the selected achievement and public link, with explicit consent", async () => {
    const user = userEvent.setup();
    render(view());
    await user.selectOptions(screen.getByRole("combobox", { name: "Choose a recent achievement" }), "older");
    await user.click(screen.getByRole("button", { name: "Share achievement" }));
    expect(mock.share).toHaveBeenCalledWith({
      title: "RockMundo achievement unlocked", text: "I unlocked “Studio Star” in RockMundo, the music career game!", url: "https://rockmundo.uk",
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Share achievement" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Copy achievement" }));
    expect(mock.copy).toHaveBeenCalledWith("I unlocked “Studio Star” in RockMundo, the music career game!\nhttps://rockmundo.uk");
  });

  it("removes the previous character's selection after switching", () => {
    const { rerender } = render(view());
    mock.profileId = "character-b";
    rerender(view());
    expect(screen.queryByRole("button", { name: "Share achievement" })).not.toBeInTheDocument();
    expect(screen.queryByText("First Gig")).not.toBeInTheDocument();
    expect(screen.getByText(/No shareable achievements yet/)).toBeInTheDocument();
    mock.profileId = null;
    rerender(view());
    expect(screen.getByText("Choose an active character to share their achievements.")).toBeInTheDocument();
  });

  it("fails closed when the earned records cannot load", async () => {
    mock.error = true;
    const user = userEvent.setup();
    render(view());
    expect(screen.getByText("Achievements could not be loaded.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share achievement" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mock.refetch).toHaveBeenCalledTimes(1);
  });

  it("preserves generic invitation sharing without a character", async () => {
    mock.profileId = null;
    const user = userEvent.setup();
    render(view());
    await user.click(screen.getByRole("button", { name: "Share RockMundo" }));
    expect(mock.share).toHaveBeenCalledWith(expect.objectContaining({ url: "https://rockmundo.uk", text: "Build a music career with me on RockMundo!" }));
  });
});
