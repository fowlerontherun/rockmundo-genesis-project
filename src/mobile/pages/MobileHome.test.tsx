import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { differenceInCalendarDays } from "date-fns";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import MobileHome from "./MobileHome";

const schedule = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "u", profileId: "p" }) }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => ({ xpWallet: null, dailyXpGrant: null, refetch: vi.fn() }) }));
vi.mock("@/mobile/hooks/useMobileDaySchedule", () => ({
  useMobileDaySchedule: (date: Date) => {
    schedule(date);
    return { data: [], warnings: [], isLoading: false, isError: false, coreScheduleAvailable: true, refetch: vi.fn() };
  },
}));

describe("mobile seven-day companion schedule", () => {
  it("loads only the chosen date and offers recent results", async () => {
    schedule.mockClear();
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/mobile"]}><Routes>
      <Route path="/mobile" element={<MobileHome />} />
      <Route path="/mobile/results" element={<div>Results screen</div>} />
    </Routes></MemoryRouter>);
    const days = within(screen.getByRole("group", { name: "Choose schedule day" })).getAllByRole("button");
    expect(days).toHaveLength(7);
    expect(days[0]).toHaveAttribute("aria-pressed", "true");
    await user.click(days[1]);
    expect(days[1]).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("No activities are scheduled for this day.")).toBeInTheDocument();
    const selected = schedule.mock.lastCall?.[0] as Date;
    expect(differenceInCalendarDays(selected, schedule.mock.calls[0][0])).toBe(1);
    await user.click(screen.getByText("Recent results & rewards"));
    expect(screen.getByText("Results screen")).toBeInTheDocument();
  });
});
