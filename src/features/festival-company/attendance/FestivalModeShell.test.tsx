import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { FestivalModeShell } from "./FestivalModeShell";
import type { FestivalPlayerAttendance } from "./festivalAttendance";

const leave = vi.hoisted(() => vi.fn());
vi.mock("./useFestivalAttendance", () => ({ useLeaveFestivalEarly: () => ({ mutate: leave }) }));
vi.mock("@/components/bug-report/BugReportButton", () => ({ BugReportButton: () => null }));
vi.mock("@/features/progression/CareerLevelIndicator", () => ({ CareerLevelIndicator: () => null }));
vi.mock("./FestivalModeActivityHub", () => ({ FestivalModeActivityHub: () => null }));
vi.mock("./FestivalModeMoments", () => ({ FestivalModeMoments: () => null }));
vi.mock("./FestivalModeMyDay", () => ({ FestivalModeMyDay: () => null }));
vi.mock("./FestivalModeRewards", () => ({ FestivalModeRewards: () => null }));
vi.mock("./FestivalModeStageSchedule", () => ({ FestivalModeStageSchedule: () => null }));

const attendance: FestivalPlayerAttendance = {
  id: "attendance", festivalLaunchId: "launch", festivalEditionId: "edition",
  festivalName: "City Lights", festivalSlug: "lights", startsOn: null, endsOn: null, cityId: null,
  admissionTicketId: "admission", ticketReference: "ticket", ticketType: "day_pass",
  includesCamping: false, includesVipArea: false, status: "attending", checkedInAt: null,
  leftAt: null, completedAt: null, createdAt: "2026-01-01",
};

function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname}{search}</output>;
}

afterEach(() => { cleanup(); leave.mockClear(); });

it.each([true, false])("returns from support without private parameters and requires leave confirmation (mobile %s)", isMobile => {
  render(<MemoryRouter initialEntries={["/inbox?thread=private"]}>
    <FestivalModeShell attendance={attendance} supportContent="Support inbox" isMobile={isMobile}>
      Festival overview
    </FestivalModeShell>
    <Location />
  </MemoryRouter>);
  expect(screen.getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(screen.getByRole("button", { name: isMobile ? "Home" : "Festival Home" }));
  expect(screen.getByText("/home?festivalTab=home")).toBeInTheDocument();
  expect(screen.getByText("Festival overview")).toBeVisible();
  const open = () => fireEvent.click(screen.getByRole("button", { name: "Leave festival" }));
  open();
  fireEvent.click(screen.getByRole("button", { name: "Stay at festival" }));
  expect(leave).not.toHaveBeenCalled();
  open();
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Leave festival" }));
  expect(leave).toHaveBeenCalledTimes(1);
  expect(leave).toHaveBeenCalledWith({ attendanceId: "attendance" });
});
