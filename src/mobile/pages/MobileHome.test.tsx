import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { differenceInCalendarDays } from "date-fns";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import MobileHome from "./MobileHome";
import MobileMoney from "./MobileMoney";

const schedule = vi.hoisted(() => vi.fn());
const connection = vi.hoisted(() => ({ offline: false, hasSnapshot: true }));
const gameSnapshot = vi.hoisted(() => ({ profileId: "p", activities: [] as Array<Record<string, unknown>> }));
const wallet = vi.hoisted(() => ({
  account: { default_currency_code: "GBP", availableBalance: 123.45, reservedBalance: 20, currentBalance: 143.45 },
  failure: false,
}));
vi.mock("@/hooks/useFinancialHistory", () => ({
  useCashAccount: () => ({ data: wallet.failure ? undefined : wallet.account, isError: wallet.failure }),
  useFinancialHistory: () => ({ data: { account: wallet.account, transactions: [] } }),
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "u", profileId: "p" }) }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => ({ profile: { id: gameSnapshot.profileId, cash: 999 }, xpWallet: null, dailyXpGrant: null, skillProgress: [], activities: gameSnapshot.activities, loading: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/useUnifiedInbox", () => ({ useUnifiedInbox: () => ({ unreadCount: 0, isLoading: false, error: null, partialError: null }) }));
vi.mock("@/mobile/hooks/useMobileDaySchedule", () => ({
  useMobileDaySchedule: (date: Date, userId: string | null, profileId: string | null) => {
    schedule(date, userId, profileId);
    return { data: [], warnings: [], isLoading: false, isError: false, coreScheduleAvailable: connection.hasSnapshot, offline: connection.offline, hasSnapshot: connection.hasSnapshot, refetch: vi.fn() };
  },
}));

describe("mobile seven-day companion schedule", () => {
  it("keeps the daily briefing on today while loading only the selected schedule day", async () => {
    schedule.mockClear();
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/results" element={<div>Results screen</div>} />
      <Route path="/mobile/band" element={<div>Band screen</div>} />
    </Routes></MemoryRouter>);
    const days = within(screen.getByRole("group", { name: "Choose schedule day" })).getAllByRole("button");
    expect(screen.getByText("Today at a glance")).toBeInTheDocument();
    expect(screen.getByText("0 unread updates")).toBeInTheDocument();
    expect(screen.getByText("Explore your skills")).toBeInTheDocument();
    expect(days).toHaveLength(7);
    expect(days[0]).toHaveAttribute("aria-pressed", "true");
    await user.click(days[1]);
    expect(days[1]).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("No activities are scheduled for this day.")).toBeInTheDocument();
    const activeCalls = schedule.mock.calls.filter((call) => call[1] === "u" && call[2] === "p");
    expect(activeCalls.some((call) => differenceInCalendarDays(call[0], activeCalls[0][0]) === 1)).toBe(true);
    expect(activeCalls.every((call) => differenceInCalendarDays(call[0], activeCalls[0][0]) <= 1)).toBe(true);
    expect(screen.getByText("Today at a glance")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Next up:/ }));
    expect(days[0]).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByText("Recent results & rewards"));
    expect(screen.getByText("Results screen")).toBeInTheDocument();
  });

  it("distinguishes an uncached offline day from a cached empty schedule", () => {
    connection.offline = true;
    connection.hasSnapshot = false;
    try {
      const { rerender } = render(<MemoryRouter><MobileHome /></MemoryRouter>);
      expect(screen.getByText("Schedule unavailable offline")).toBeInTheDocument();
      expect(screen.queryByText("Open day")).not.toBeInTheDocument();
      connection.hasSnapshot = true;
      rerender(<MemoryRouter><MobileHome /></MemoryRouter>);
      expect(screen.getByText("Schedule not verified")).toBeInTheDocument();
      expect(screen.getByText(/Showing last loaded schedule/)).toBeInTheDocument();
      connection.offline = false;
      rerender(<MemoryRouter><MobileHome /></MemoryRouter>);
      expect(screen.getByText("Open day")).toBeInTheDocument();
    } finally {
      connection.offline = false;
      connection.hasSnapshot = true;
    }
  });

  it("opens the secondary read-only band snapshot from the home schedule", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/band" element={<div>Band screen</div>} />
    </Routes></MemoryRouter>);
    await user.click(screen.getByText("Band & gigs"));
    expect(screen.getByText("Band screen")).toBeInTheDocument();
  });

  it("opens the gig-day briefing from the schedule", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/gig-day" element={<div>Gig-day screen</div>} />
    </Routes></MemoryRouter>);
    await user.click(screen.getByText("Gig day"));
    expect(screen.getByText("Gig-day screen")).toBeInTheDocument();
  });

  it("opens music progress as a secondary companion view", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/music-progress" element={<div>Music progress screen</div>} />
    </Routes></MemoryRouter>);
    await user.click(screen.getByText("Music progress"));
    expect(screen.getByText("Music progress screen")).toBeInTheDocument();
  });

  it("keeps music and social companion shortcuts compact and offers sharing", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/share" element={<div>Share screen</div>} />
    </Routes></MemoryRouter>);
    expect(within(screen.getByRole("group", { name: "Music companion shortcuts" })).getAllByRole("button")).toHaveLength(4);
    expect(within(screen.getByRole("group", { name: "Social companion shortcuts" })).getAllByRole("button")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(screen.getByText("Share screen")).toBeInTheDocument();
  });

  it("opens the lightweight social check-in from the schedule", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/social-checkin" element={<div>Social check-in screen</div>} />
    </Routes></MemoryRouter>);
    await user.click(screen.getByText("Social check-in"));
    expect(screen.getByText("Social check-in screen")).toBeInTheDocument();
  });

  it("takes a player directly from their briefing to the inbox", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/inbox" element={<div>Inbox screen</div>} />
    </Routes></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: /Inbox: 0 unread updates/ }));
    expect(screen.getByText("Inbox screen")).toBeInTheDocument();
  });

  it("never exposes a prior character's activity while GameData changes characters", () => {
    gameSnapshot.profileId = "previous-character";
    gameSnapshot.activities = [{ id: "old-result", created_at: "2026-11-30T10:00:00Z", message: "Private old-character result" }];
    try {
      render(<MemoryRouter><MobileHome /></MemoryRouter>);
      expect(screen.getByText("Checking results…")).toBeInTheDocument();
      expect(screen.queryByText("Private old-character result")).not.toBeInTheDocument();
    } finally {
      gameSnapshot.profileId = "p";
      gameSnapshot.activities = [];
    }
  });
});

describe("Today cash balance", () => {
  it("shows the GBP spendable amount on Today and after opening Money", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/money" element={<MobileMoney />} />
    </Routes></MemoryRouter>);

    const cash = screen.getByRole("link", { name: /^Cash/ });
    expect(cash).toHaveTextContent("£123.45");
    expect(cash).not.toHaveTextContent(/\$|999|143/);
    await user.click(cash);
    expect(screen.getByTestId("mobile-money-available")).toHaveTextContent("£123.45");
    expect(screen.getByText(/£20 more is held/)).toHaveTextContent("£143.45");
  });

  it("does not use the legacy cash snapshot when the account cannot be read", () => {
    wallet.failure = true;
    try {
      render(<MemoryRouter><MobileHome /></MemoryRouter>);
      const cash = screen.getByRole("link", { name: /^Cash/ });
      expect(cash).toHaveTextContent("Unavailable");
      expect(cash).not.toHaveTextContent(/\$|999/);
    } finally {
      wallet.failure = false;
    }
  });
});
