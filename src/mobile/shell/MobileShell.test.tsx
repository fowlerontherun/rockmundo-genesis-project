import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { BottomNav } from "./BottomNav";
import { MobileShell } from "./MobileShell";
import { FabMenu } from "./FabMenu";
import { MobileActivityBar } from "./MobileActivityBar";
import { useLanguageStore } from "@/hooks/useTranslation";

vi.mock("./TopAppBar", () => ({ TopAppBar: () => null }));
vi.mock("./MobileRadioStrip", () => ({ MobileRadioStrip: () => null }));
vi.mock("@/mobile/alerts/MobileAlertWatcher", () => ({ MobileAlertWatcher: () => null }));

const mockGameData = vi.hoisted(() => ({
  activityStatus: null as null | { activity_type: string; status: string; ends_at: string; metadata: { title: string } },
  profile: { id: "profile", display_name: "Test Player", username: "tester" },
  loading: false,
}));

vi.mock("@/hooks/useGameData", () => ({ useGameData: () => mockGameData }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "user", profileId: "profile" }) }));
vi.mock("@/mobile/hooks/useMobileDaySchedule", () => ({ useMobileDaySchedule: () => ({ data: [] }) }));
vi.mock("@/hooks/useNotificationsFeed", () => ({ useNotificationsFeed: () => ({ unreadCount: 0, notifications: [], markRead: vi.fn(), isLoading: false }) }));

describe("mobile shell navigation", () => {
  it("resets Today and booking view changes without jumping on filter changes", async () => {
    useLanguageStore.getState().setLanguage("en");
    const user = userEvent.setup();
    const scroll = vi.spyOn(HTMLElement.prototype, "scrollTo");
    try {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={["/mobile"]}>
            <MobileShell>
              <Link to="/mobile?day=2">Change day</Link>
              <Link to="/mobile?view=book">Open booking</Link>
              <Link to="/mobile?view=book&activity=recovery">Open recovery</Link>
            </MobileShell>
          </MemoryRouter>
        </QueryClientProvider>,
      );

      const main = screen.getByRole("main", { name: "Companion page" });
      scroll.mockClear();
      await user.click(screen.getByRole("link", { name: "Change day" }));
      expect(scroll).not.toHaveBeenCalled();

      await user.click(screen.getByRole("link", { name: "Open booking" }));
      expect(scroll).toHaveBeenCalledOnce();
      expect(scroll.mock.contexts[0]).toBe(main);

      await user.click(screen.getByRole("link", { name: "Open recovery" }));
      expect(scroll).toHaveBeenCalledTimes(2);

      await user.click(screen.getByRole("link", { name: "Today" }));
      expect(scroll).toHaveBeenCalledTimes(3);
    } finally {
      scroll.mockRestore();
    }
  });

  it("renders the companion navigation destinations without desktop navigation", () => {
    useLanguageStore.getState().setLanguage('en');
    render(<MemoryRouter initialEntries={["/career/songs"]}><BottomNav /></MemoryRouter>);
    expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
    for (const label of ["Today", "Music", "Career", "Social", "More"]) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.queryByText("ModuleTabs")).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /primary/i }).className).not.toContain("fixed");
  });

  it("marks the correct parent navigation tab for nested companion routes", () => {
    useLanguageStore.getState().setLanguage("en");
    render(<MemoryRouter initialEntries={["/mobile/conversation/character-id"]}><BottomNav /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Social" })).toHaveAttribute("aria-current", "location");
    expect(screen.getByRole("link", { name: "Today" })).not.toHaveAttribute("aria-current");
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
    await user.click(screen.getByRole("button", { name: /open quick actions/i }));
    const search = screen.getByRole("searchbox", { name: "Find an action" });
    expect(search).not.toHaveFocus();
    await user.type(search, "gig day");
    expect(screen.getByRole("button", { name: "Gig Day" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Band & Gigs" })).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "xyz-no-match");
    expect(screen.getByRole("status")).toHaveTextContent("No quick actions match");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /open quick actions/i })).toHaveFocus());
    await user.click(screen.getByRole("button", { name: /open quick actions/i }));
    expect(screen.getByRole("searchbox", { name: "Find an action" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Gig Day" })).toBeInTheDocument();
  });

  it("hides the previous character's active status while switching", () => {
    mockGameData.activityStatus = { activity_type: "skill_practice", status: "active", ends_at: new Date(Date.now() + 900000).toISOString(), metadata: { title: "Old character activity" } };
    mockGameData.profile.id = "previous-profile";
    try {
      const { rerender } = render(<MemoryRouter><MobileActivityBar /></MemoryRouter>);
      expect(screen.queryByLabelText(/current activity/i)).not.toBeInTheDocument();
      mockGameData.profile.id = "profile";
      mockGameData.loading = true;
      rerender(<MemoryRouter><MobileActivityBar /></MemoryRouter>);
      expect(screen.queryByLabelText(/current activity/i)).not.toBeInTheDocument();
    } finally {
      mockGameData.profile.id = "profile";
      mockGameData.loading = false;
      mockGameData.activityStatus = null;
    }
  });

  it("shows current activity bar only for active timed activities", () => {
    mockGameData.activityStatus = null;
    const { rerender } = render(<MemoryRouter><MobileActivityBar /></MemoryRouter>);
    expect(screen.queryByLabelText(/current activity/i)).not.toBeInTheDocument();
    mockGameData.activityStatus = { activity_type: "skill_practice", status: "active", ends_at: new Date(Date.now() + 900000).toISOString(), metadata: { title: "Practising Guitar" } };
    rerender(<MemoryRouter><MobileActivityBar /></MemoryRouter>);
    const activity = screen.getByLabelText(/current activity: Practising Guitar/i);
    expect(activity).toBeInTheDocument();
    expect(activity.className).not.toContain("fixed");
    mockGameData.activityStatus = null;
  });
});
