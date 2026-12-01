import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MobileWeeklySummary } from "./MobileWeeklySummary";

const mock = vi.hoisted(() => ({
  load: vi.fn(),
  refetch: vi.fn(),
  data: { start: "2026-11-24T18:30:00Z", end: "2026-12-01T18:30:00Z", xpEarned: 250, skillsAwardedXp: 3, completedActivities: 8, completedGigActivities: 2, writingCompleted: 1, achievementsUnlocked: 0 as number | null },
}));

vi.mock("./useWeeklyCareerSummary", () => ({
  useWeeklyCareerSummary: (userId: string, profileId: string) => {
    mock.load(userId, profileId);
    return { data: mock.data, isLoading: false, isError: false, isFetching: false, refetch: mock.refetch };
  },
}));

describe("mobile weekly career card", () => {
  beforeEach(() => {
    mock.load.mockClear();
    mock.refetch.mockClear();
    mock.data.achievementsUnlocked = 0;
  });
  it("loads only on request and scopes the request to the current account and character", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><MobileWeeklySummary userId="account" profileId="character" /></MemoryRouter>);
    expect(mock.load).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "View weekly summary" }));
    expect(mock.load).toHaveBeenCalledWith("account", "character");
    expect(screen.getByText("Recorded XP earned")).toBeInTheDocument();
    expect(screen.getByText("250")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh weekly summary" }));
    expect(mock.refetch).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Hide weekly summary" }));
    expect(screen.queryByText("Recorded XP earned")).not.toBeInTheDocument();
  });
  it("shows unavailable records separately from a verified zero", async () => {
    mock.data.achievementsUnlocked = null;
    const user = userEvent.setup();
    render(<MemoryRouter><MobileWeeklySummary userId="account" profileId="character" /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "View weekly summary" }));
    expect(screen.getByRole("status")).toHaveTextContent("Some records are unavailable");
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText("250")).toBeInTheDocument();
  });
});
