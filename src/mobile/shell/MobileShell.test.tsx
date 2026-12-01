import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { BottomNav } from "./BottomNav";
import { FabMenu } from "./FabMenu";
import { MobileActivityBar } from "./MobileActivityBar";
import { useLanguageStore } from "@/hooks/useTranslation";

const mockGameData = vi.hoisted(() => ({
  activityStatus: null as null | { activity_type: string; status: string; ends_at: string; metadata: { title: string } },
  profile: { display_name: "Test Player", username: "tester" },
}));

vi.mock("@/hooks/useGameData", () => ({ useGameData: () => mockGameData }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "user", profileId: "profile" }) }));
vi.mock("@/mobile/hooks/useMobileDaySchedule", () => ({ useMobileDaySchedule: () => ({ data: [] }) }));
vi.mock("@/hooks/useNotificationsFeed", () => ({ useNotificationsFeed: () => ({ unreadCount: 0, notifications: [], markRead: vi.fn(), isLoading: false }) }));

describe("mobile shell navigation", () => {
  it("renders the companion navigation destinations without desktop navigation", () => {
    useLanguageStore.getState().setLanguage('en');
    render(<MemoryRouter initialEntries={["/career/songs"]}><BottomNav /></MemoryRouter>);
    expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
    for (const label of ["Schedule", "Inbox", "Chat", "XP / AP", "Learn"]) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.queryByText("ModuleTabs")).not.toBeInTheDocument();
  });

  it("groups all quick actions for daily, music, social and other companion tasks", async () => {
    useLanguageStore.getState().setLanguage("en");
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile/social"]}><FabMenu /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: /open quick actions/i }));
    for (const heading of ["Daily essentials", "Music & career", "Connect & share", "More"]) {
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    }
    for (const action of [
      "My Schedule", "Book Activity", "Inbox", "Notifications",
      "Gig Day", "Band & Gigs", "Music Progress", "Festivals", "Recent Results", "Spend XP and AP", "Education",
      "Game Chat", "Social Check-in", "Share", "Feedback",
    ]) {
      expect(screen.getByRole("button", { name: action })).toBeInTheDocument();
    }
  });

  it("filters companion actions and clears the search when closed", async () => {
    useLanguageStore.getState().setLanguage("en");
    const user = userEvent.setup();
    render(<MemoryRouter><FabMenu /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Open quick actions" }));
    const search = screen.getByRole("searchbox", { name: "Find an action" });
    await user.type(search, "gig day");
    expect(screen.getByRole("button", { name: "Gig Day" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Band & Gigs" })).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "xyz-no-match");
    expect(screen.getByRole("status")).toHaveTextContent("No quick actions match");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Open quick actions" }));
    expect(screen.getByRole("searchbox", { name: "Find an action" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Gig Day" })).toBeInTheDocument();
  });

  it("shows current activity bar only for active timed activities", () => {
    mockGameData.activityStatus = null;
    const { rerender } = render(<MemoryRouter><MobileActivityBar /></MemoryRouter>);
    expect(screen.queryByLabelText(/current activity/i)).not.toBeInTheDocument();
    mockGameData.activityStatus = { activity_type: "skill_practice", status: "active", ends_at: new Date(Date.now() + 900000).toISOString(), metadata: { title: "Practising Guitar" } };
    rerender(<MemoryRouter><MobileActivityBar /></MemoryRouter>);
    expect(screen.getByLabelText(/current activity: Practising Guitar/i)).toBeInTheDocument();
  });
});
