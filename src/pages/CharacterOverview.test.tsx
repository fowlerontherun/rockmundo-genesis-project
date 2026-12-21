vi.mock("@/config/uiV2", () => ({ uiV2Class: undefined }));
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CharacterOverview from "./CharacterOverview";

vi.mock("@/hooks/use-auth-context", () => ({ useAuth: () => ({ user: { id: "user" }, loading: false }) }));
vi.mock("@/hooks/useGameCalendar", () => ({ useGameCalendar: () => ({ data: null }) }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => ({
  profile: { id: "profile", display_name: "Test Artist", level: 12, health: 0, energy: 80 },
  xpWallet: { skill_xp_balance: 0 }, skillProgress: [], activities: [],
  activityStatus: null, loading: false, error: null, refetch: vi.fn(),
}) }));
vi.mock("@/components/achievements/PinnedBadgesPanel", () => ({ PinnedBadgesPanel: () => <p>Badge details</p> }));

describe("Character overview layout", () => {
  it("shows key metrics, keeps zero values and provides one edit action", () => {
    render(<MemoryRouter initialEntries={["/character"]}><CharacterOverview /></MemoryRouter>);
    const summary = screen.getByRole("region", { name: "Character statistics" });
    expect(summary).toHaveTextContent("12/100");
    expect(summary).toHaveTextContent("0%");
    expect(summary).toHaveTextContent("80%");
    expect(screen.getByRole("link", { name: /Skill XP.*0/i })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Edit character" })).toHaveLength(1);
  });
  it("retains secondary details in a closed native disclosure", () => {
    render(<MemoryRouter initialEntries={["/character"]}><CharacterOverview /></MemoryRouter>);
    const trigger = screen.getByText("Skills, achievements and recent events");
    const disclosure = trigger.closest("details")!;
    expect(disclosure).not.toHaveAttribute("open");
    expect(disclosure).toHaveTextContent("Badge details");
    fireEvent.click(trigger);
    // Native disclosure behavior is browser-owned; explicitly verify its content remains present.
    expect(disclosure).toHaveTextContent("Recent events");
  });
});
