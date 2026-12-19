import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FestivalCompanyEditionsPage } from "./FestivalCompanyEditionsPage";
import { getFestivalCompanyEditions } from "./repository";
import type { FestivalCompanyEdition } from "./repository";

vi.mock("./repository", () => ({ festivalCompanyEditionsQueryKey: (id: string) => ["editions", id], getFestivalCompanyEditions: vi.fn() }));
vi.mock("@/features/festivals/ui/FestivalOwnerNavigation", () => ({ FestivalOwnerNavigation: () => null }));

const edition = (id: string, year: number, editable: boolean): FestivalCompanyEdition => ({
  festivalEditionId: id, editionYear: year, editable, name: `Festival year ${year}`, status: editable ? "planning" : "completed",
  startsOn: null, endsOn: null, preferredMonth: null, countryCode: null, cityId: null, currencyCode: "GBP", vibe: null, siteType: null,
  durationDays: null, environmentalPolicy: null, festivalScale: null, marketingEmphasis: null, expectedCapacity: null, estimatedOperatingCostMinor: 0,
  planningStatus: "not_started", readinessScore: 0, version: 1, lockedAt: null, creationSource: "annual", planBindings: { configuration: true, site: false, artists: false, tickets: false, operations: false, sponsorship: false, timetable: false },
});
beforeEach(() => vi.clearAllMocks());
function show(editions: FestivalCompanyEdition[], canPlanNext = false, url = "/?keep=1") {
  vi.mocked(getFestivalCompanyEditions).mockResolvedValue({ festivalCompanyId: "company", publicName: "Rock Festival", companyStatus: "active", setupCompleted: true, canPlanNext, currentGameYear: 4, editions });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[url]}><FestivalCompanyEditionsPage festivalCompanyId="company" /></MemoryRouter></QueryClientProvider>);
}
describe("current festival and previous results", () => {
  it("shows only one current edition and switches to results without mixing them", async () => {
    show([edition("current", 4, true), edition("later", 5, true), edition("past", 3, false)]);
    expect(await screen.findByText("Festival year 4")).toBeInTheDocument();
    expect(screen.queryByText("Festival year 5")).not.toBeInTheDocument();
    expect(screen.queryByText("Festival year 3")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous results" }));
    expect(await screen.findByText("Festival year 3")).toBeInTheDocument();
    expect(screen.queryByText("Festival year 4")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View result" })).toHaveAttribute("href", "/festival-company/company/editions/past/history");
  });
  it("honours a results deep link", async () => {
    show([edition("current", 4, true), edition("past", 3, false)], false, "/?view=results");
    expect(await screen.findByText("Festival year 3")).toBeInTheDocument();
    expect(screen.queryByText("Festival year 4")).not.toBeInTheDocument();
  });
  it("cannot create an edition when server availability is false", async () => {
    show([], false);
    expect(await screen.findByRole("button", { name: "Plan next annual Festival" })).toBeDisabled();
  });
});