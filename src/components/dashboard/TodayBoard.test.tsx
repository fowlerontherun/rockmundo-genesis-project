import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import { TodayBoard, type BoardProps } from "./TodayBoard";
import { DASHBOARD_QUICK_ACTIONS } from "./DashboardQuickActions";

afterEach(cleanup);
function show(props: Partial<BoardProps> = {}) {
  render(
    <MemoryRouter>
      <TodayBoard artist={{ name: "Solo" }} messages={{}} objectives="Goals" {...props} />
    </MemoryRouter>,
  );
}

it("keeps solo management and every quick action reachable", () => {
  show();
  expect(screen.getByRole("link", { name: /Solo artist/ }).getAttribute("href")).toBe("/hub/character");
  for (const { label, to } of DASHBOARD_QUICK_ACTIONS) {
    expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(to);
  }
  expect(screen.queryByRole("progressbar")).toBeNull();
});

it("shows active work before future plans and uses venue capacity", () => {
  const scheduled_start = "2026-01-01T00:00:00Z";
  show({
    band: { name: "Test Band", logo_url: null, primary_genre: null },
    gig: { scheduled_date: scheduled_start, tickets_sold: 0, venues: { name: "Hall", capacity: 200 } },
    events: [
      { title: "Lesson", status: "scheduled", scheduled_start },
      { title: "Session", status: "in_progress", scheduled_start },
    ],
    session: {
      scheduled_start,
      scheduled_end: "2026-01-01T01:00:00Z",
      status: "in_progress",
      songs: { title: "Single" },
    },
  });
  expect(screen.getByRole("link", { name: /Test Band/ }).getAttribute("href")).toBe("/band");
  expect(screen.getByRole("link", { name: /In progress Session/ })).toBeTruthy();
  expect(screen.getByRole("progressbar", { name: "Tickets sold" }).getAttribute("max")).toBe("200");
  expect(screen.getByRole("progressbar", { name: /recording/ })).toBeTruthy();
});

it("distinguishes failed or pending reads from empty results", () => {
  show({ messages: { band: "Unavailable", gig: "Loading…", events: "Unavailable" } });
  expect(screen.queryByText("Solo artist")).toBeNull();
  expect(screen.queryByText(/No upcoming gig/)).toBeNull();
  expect(screen.queryByText(/Nothing booked/)).toBeNull();
});
