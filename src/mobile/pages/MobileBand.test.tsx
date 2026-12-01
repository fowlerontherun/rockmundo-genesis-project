import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileBand from "./MobileBand";

const mock = vi.hoisted(() => ({
  snapshot: null as unknown as ReturnType<typeof ready>,
  changeBand: vi.fn(),
}));
vi.mock("../band/useMobileBandSnapshot", () => ({ useMobileBandSnapshot: () => mock.snapshot }));

const band = { id: "band-a", name: "Test Echo", status: "active", total_fans: 1234, fame: 45, performance_count: 8 };
const ready = (overrides: Record<string, unknown> = {}) => ({
  profileId: "player-a", isProfileLoading: false, profileError: null, bands: [band], selectedBand: band,
  setPreferredBandId: mock.changeBand, membership: { isLoading: false, isFetching: false, isError: false, refetch: vi.fn() },
  gigs: { isLoading: false, isFetching: false, isError: false, data: [], refetch: vi.fn() },
  outcomes: { isLoading: false, isFetching: false, isError: false, data: [], refetch: vi.fn() },
  refresh: vi.fn(), ...overrides,
});

describe("mobile band and gig snapshot", () => {
  beforeEach(() => { mock.changeBand.mockClear(); mock.snapshot = ready(); });

  it("does not mistake unavailable memberships for having no band", () => {
    mock.snapshot = ready({ membership: { isLoading: false, isFetching: false, isError: true, refetch: vi.fn() } });
    render(<MemoryRouter><MobileBand /></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded");
    expect(screen.queryByText("No band to show")).not.toBeInTheDocument();
  });

  it("guides players without active membership back to desktop band management", () => {
    mock.snapshot = ready({ bands: [], selectedBand: null });
    render(<MemoryRouter><MobileBand /></MemoryRouter>);
    expect(screen.getByText("No band to show")).toBeInTheDocument();
    expect(screen.getByText(/Join or create a band in the desktop game/)).toBeInTheDocument();
  });

  it("renders real ticket sales, clearly labelled forecasts and recent performance outcomes", () => {
    mock.snapshot = ready({
      gigs: { isLoading: false, isFetching: false, isError: false, refetch: vi.fn(), data: [{
        id: "gig-a", band_id: "band-a", scheduled_date: "2030-05-10T20:00:00Z", status: "confirmed",
        tickets_sold: 100, predicted_tickets: 200,
        venues: { name: "The Echo Room", capacity: 350, location: null, cities: { name: "London", timezone: "Europe/London" } },
      }] },
      outcomes: { isLoading: false, isFetching: false, isError: false, refetch: vi.fn(), data: [{
        id: "result-a", band_id: "band-a", gig_id: "gig-old", venue_name: "The Old Stage",
        performance_grade: "A", actual_attendance: 230, fame_gained: 5, created_at: "2026-10-31T20:00:00Z",
      }] },
    });
    render(<MemoryRouter><MobileBand /></MemoryRouter>);
    expect(screen.getByText("Test Echo")).toBeInTheDocument();
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("The Echo Room")).toBeInTheDocument();
    expect(screen.getByText("100 tickets sold")).toBeInTheDocument();
    expect(screen.getByText("50% of predicted 200 ticket sales")).toBeInTheDocument();
    expect(screen.getByText("Venue size: 350 (physical capacity)")).toBeInTheDocument();
    expect(screen.getByText("The Old Stage")).toBeInTheDocument();
    expect(screen.getByText("Grade A · 230 attended")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /book gig|cancel gig|ticket price|band finance/i })).not.toBeInTheDocument();
  });

  it("does not treat missing sales as zero and lets users switch active bands", async () => {
    const other = { ...band, id: "band-b", name: "Side Project" };
    mock.snapshot = ready({ bands: [band, other], gigs: { isLoading: false, isFetching: false, isError: false, refetch: vi.fn(), data: [{
      id: "gig-a", band_id: "band-a", scheduled_date: "2030-05-10T20:00:00Z", status: "scheduled",
      tickets_sold: null, predicted_tickets: 200, venues: null,
    }] } });
    const user = userEvent.setup();
    render(<MemoryRouter><MobileBand /></MemoryRouter>);
    expect(screen.getByText("Ticket sales not reported")).toBeInTheDocument();
    expect(screen.queryByText(/0% of predicted/)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Choose band" }), "band-b");
    expect(mock.changeBand).toHaveBeenCalledWith("band-b");
  });
});
