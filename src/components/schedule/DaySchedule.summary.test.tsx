import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DaySchedule } from "./DaySchedule";

const { useScheduledActivities } = vi.hoisted(() => ({ useScheduledActivities: vi.fn() }));
vi.mock("@/hooks/useScheduledActivities", () => ({ useScheduledActivities }));

const activity = (id: string, status: string, startOffset: number, endOffset: number) => ({
  id, title: id, status, activity_type: "other",
  scheduled_start: new Date(Date.now() + startOffset * 60_000).toISOString(),
  scheduled_end: new Date(Date.now() + endOffset * 60_000).toISOString(),
});
const renderSchedule = (historyOnly = false) => render(
  <MemoryRouter><DaySchedule date={new Date()} userId="player" historyOnly={historyOnly} /></MemoryRouter>
);

describe("Schedule summary panels", () => {
  beforeEach(() => {
    useScheduledActivities.mockReset();
    useScheduledActivities.mockReturnValue({
      data: [
        activity("Upcoming rehearsal", "scheduled", 30, 60),
        activity("Current lesson", "in_progress", -30, 30),
        activity("Finished gig", "completed", -120, -60),
      ],
      isLoading: false, error: null, refetch: vi.fn(),
    });
  });

  it("shows counts from the loaded activities and drills down with one click", () => {
    renderSchedule();
    expect(screen.getByRole("button", { name: "All: 3 activities" })).toHaveAttribute("aria-pressed", "true");
    const current = screen.getByRole("button", { name: "Current: 1 activities" });
    expect(screen.getByRole("button", { name: "Upcoming: 1 activities" })).toBeVisible();
    expect(screen.getByRole("button", { name: "History: 1 activities" })).toBeVisible();
    fireEvent.click(current);
    expect(current).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Current lesson")).toBeVisible();
    expect(screen.queryByText("Upcoming rehearsal")).not.toBeInTheDocument();
    expect(screen.queryByText("Finished gig")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 activity");
  });

  it("does not present misleading zero counts while loading or on error", () => {
    useScheduledActivities.mockReturnValue({ isLoading: true, refetch: vi.fn() });
    const { rerender } = renderSchedule();
    expect(screen.queryByRole("group", { name: "Filter activities" })).not.toBeInTheDocument();
    useScheduledActivities.mockReturnValue({ isLoading: false, error: new Error("Unavailable"), refetch: vi.fn() });
    rerender(<MemoryRouter><DaySchedule date={new Date()} userId="player" /></MemoryRouter>);
    expect(screen.queryByRole("group", { name: "Filter activities" })).not.toBeInTheDocument();
  });

  it("keeps the history-only route focused on finished activities", () => {
    renderSchedule(true);
    expect(screen.queryByRole("group", { name: "Filter activities" })).not.toBeInTheDocument();
    expect(screen.getByText("Finished gig")).toBeVisible();
    expect(screen.queryByText("Current lesson")).not.toBeInTheDocument();
  });
});
