import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileGigDay from "./MobileGigDay";

const mock = vi.hoisted(() => ({
  profileId: "character-a" as string | null,
  band: { id: "band-a", name: "The Signals", status: "active", fame: 10, total_fans: 15, performance_count: 2 },
  gigs: [{ id: "gig-a", band_id: "band-a", scheduled_date: "2027-03-10T19:00:00Z", status: "confirmed", setlist_id: "set-a" as string | null, tour_id: "tour-a" as string | null, tickets_sold: 23, predicted_tickets: 50, venues: { name: "The Atrium", capacity: 100, location: "Harbour Street", cities: { id: "city-a", name: "London", timezone: "Europe/London" } } }],
  gigsLoading: false,
  gigsError: false,
  setlistError: false,
  travelError: false,
  setlist: { name: "First Night", songs: [{ id: "song-a", position: 1, is_encore: false, songs: { title: "Opening Act", duration_seconds: 210 } }, { id: "song-b", position: 2, is_encore: true, songs: { title: "Final Song", duration_seconds: 220 } }] } as null | { name: string; songs: Array<{ id: string; position: number; is_encore: boolean; songs: { title: string; duration_seconds: number } }> },
  travel: { id: "leg-a", departure_date: "2027-03-09T11:00:00Z", arrival_date: "2027-03-09T14:00:00Z", travel_mode: "train", status: "scheduled", from_city: { name: "Bristol" }, to_city: { name: "London" } } as null | { id: string; departure_date: string; arrival_date: string; travel_mode: string; status: string; from_city: { name: string }; to_city: { name: string } },
  detailsArgs: vi.fn(),
}));

vi.mock("../band/useMobileBandSnapshot", () => ({ useMobileBandSnapshot: () => ({
  profileId: mock.profileId, isProfileLoading: false, profileError: null,
  bands: [mock.band], selectedBand: mock.band, setPreferredBandId: vi.fn(),
  membership: { isLoading: false, isError: false, isFetching: false, refetch: vi.fn() },
  gigs: { data: mock.gigs, isLoading: mock.gigsLoading, isError: mock.gigsError, isFetching: false, refetch: vi.fn() },
  refresh: vi.fn(),
}) }));

vi.mock("../gigDay/useGigDayDetails", () => ({ useGigDayDetails: (...args: unknown[]) => {
  mock.detailsArgs(...args);
  return {
    setlist: { data: mock.setlist, isLoading: false, isError: mock.setlistError, isFetching: false, refetch: vi.fn() },
    travel: { data: mock.travel, isLoading: false, isError: mock.travelError, isFetching: false, refetch: vi.fn() },
  };
} }));

describe("mobile gig-day companion", () => {
  beforeEach(() => {
    mock.profileId = "character-a"; mock.gigsLoading = false; mock.gigsError = false;
    mock.setlistError = false; mock.travelError = false;
    mock.gigs[0].setlist_id = "set-a"; mock.gigs[0].tour_id = "tour-a";
    mock.setlist = { name: "First Night", songs: [{ id: "song-a", position: 1, is_encore: false, songs: { title: "Opening Act", duration_seconds: 210 } }, { id: "song-b", position: 2, is_encore: true, songs: { title: "Final Song", duration_seconds: 220 } }] };
    mock.travel = { id: "leg-a", departure_date: "2027-03-09T11:00:00Z", arrival_date: "2027-03-09T14:00:00Z", travel_mode: "train", status: "scheduled", from_city: { name: "Bristol" }, to_city: { name: "London" } };
    mock.detailsArgs.mockClear();
  });

  it("shows only a read-only booked gig, setlist and matching tour arrival", () => {
    render(<MemoryRouter><MobileGigDay /></MemoryRouter>);
    expect(screen.getByRole("status", { name: "Gig countdown" })).toHaveTextContent("The Atrium");
    expect(screen.getByText("Harbour Street · London")).toBeInTheDocument();
    expect(screen.getByText("Venue local time")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Setlist/ }));
    expect(screen.getByText("First Night")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Assigned setlist songs" })).toHaveTextContent("Opening Act");
    expect(screen.getByText("Encore")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Travel/ }));
    expect(screen.getByText("Bristol → London")).toBeInTheDocument();
    expect(mock.detailsArgs).toHaveBeenCalledWith("character-a", "band-a", mock.gigs[0]);
    expect(screen.queryByRole("button", { name: /book gig|change setlist|manage travel/i })).not.toBeInTheDocument();
  });

  it("keeps data hidden without an active character", () => {
    mock.profileId = null;
    render(<MemoryRouter><MobileGigDay /></MemoryRouter>);
    expect(screen.getByText("No active character")).toBeInTheDocument();
    expect(screen.queryByText("Opening Act")).not.toBeInTheDocument();
    expect(screen.queryByText("The Atrium")).not.toBeInTheDocument();
  });

  it("distinguishes unassigned setlist and unlinked tour from load failures", () => {
    mock.gigs[0].setlist_id = null;
    mock.gigs[0].tour_id = null;
    render(<MemoryRouter><MobileGigDay /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /^Setlist/ }));
    expect(screen.getByText("No setlist assigned")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Travel/ }));
    expect(screen.getByText(/This is not linked to a tour/)).toBeInTheDocument();
    expect(screen.queryByText("Opening Act")).not.toBeInTheDocument();
    expect(screen.queryByText("Bristol → London")).not.toBeInTheDocument();
  });

  it("shows explicit errors rather than a false empty state", () => {
    mock.setlistError = true;
    mock.travelError = true;
    render(<MemoryRouter><MobileGigDay /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /^Setlist/ }));
    expect(screen.getByText("Assigned setlist could not be loaded.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Travel/ }));
    expect(screen.getByText("Tour travel could not be loaded.")).toBeInTheDocument();
  });

  it("downloads a reminder file without changing a game record", async () => {
    const user = userEvent.setup();
    const objectUrl = vi.fn(() => "blob:calendar-reminder");
    const revokeUrl = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: objectUrl });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeUrl });
    try {
      render(<MemoryRouter><MobileGigDay /></MemoryRouter>);
      await user.click(screen.getByRole("button", { name: "Download calendar reminders" }));
      expect(objectUrl).toHaveBeenCalledOnce();
      expect(click).toHaveBeenCalledOnce();
    } finally {
      click.mockRestore();
    }
  });
});
