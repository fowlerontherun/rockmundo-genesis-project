import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FestivalArtistGlance } from "./FestivalArtistGlance";
import { FestivalOwnerNextStep } from "./FestivalOwnerNextStep";

const appearances = vi.hoisted(() => ({ data: [] as unknown[], isLoading: false, isError: false }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "p1" }) }));
vi.mock("@/features/festivals/appearances/useMyBandFestivalAppearances", () => ({
  useMyBandFestivalAppearances: () => appearances,
}));

const company = "22222222-2222-4222-8222-222222222222";
const editionId = "33333333-3333-4333-8333-333333333333";
const edition = (overrides: Record<string, unknown>) => ({
  festivalEditionId: editionId, status: "planning", planningStatus: "ready", readinessScore: 100,
  startsOn: null, endsOn: null, planBindings: { site: true }, ...overrides,
}) as never;

afterEach(() => { cleanup(); appearances.data = []; appearances.isError = false; });

describe("owner next step card", () => {
  it("keeps the owner on the plan until it is ready", () => {
    render(<MemoryRouter><FestivalOwnerNextStep festivalCompanyId={company} canPlanNext={false}
      edition={edition({ status: "on_sale", planningStatus: "in_progress", readinessScore: 40 })} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Continue the plan/ })).toHaveAttribute("href", `/festival-company/${company}/editions/${editionId}`);
    expect(screen.getByText(/40% ready/)).toBeInTheDocument();
  });
  it("sends a ready festival to the line-up", () => {
    render(<MemoryRouter><FestivalOwnerNextStep festivalCompanyId={company} canPlanNext={false} edition={edition({})} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Open line-up/ })).toHaveAttribute("href", `/festival-company/${company}/editions/${editionId}/applications`);
  });
  it("offers next year's planning when there is no current festival", () => {
    render(<MemoryRouter><FestivalOwnerNextStep festivalCompanyId={company} canPlanNext edition={null} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Plan next annual Festival/ })).toHaveAttribute("href", `/festival-company/${company}/editions`);
  });
});

describe("band at-a-glance panel", () => {
  it("lists only the things waiting for a reply", () => {
    render(<MemoryRouter><FestivalArtistGlance waiting={{ invitations: 0, offers: 2, applications: 0 }} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Offers to answer/ })).toHaveAttribute("href", "#festival-offers");
    expect(screen.queryByRole("link", { name: /Invitations to answer/ })).toBeNull();
    expect(screen.getByText(/No confirmed Festival dates yet/)).toBeInTheDocument();
  });
  it("says so when nothing is waiting and shows upcoming dates without inventing a set time", () => {
    appearances.data = [{
      bookingId: "b1", bandName: "Shockmasters", festivalName: "Owner Festival", festivalSlug: "owner-festival",
      festivalCompanyId: company, editionId, festivalDate: "2999-06-10", venueTimezone: "Europe/London",
      stageName: null, timeConfirmed: false, confirmedStartAt: null, confirmedEndAt: null,
    }];
    render(<MemoryRouter><FestivalArtistGlance waiting={{ invitations: 0, offers: 0, applications: 0 }} /></MemoryRouter>);
    expect(screen.getByText("Nothing needs an answer right now.")).toBeInTheDocument();
    expect(screen.getByText(/Stage to be announced · Set time TBA/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Owner Festival/ })).toHaveAttribute("href", `/world/festivals/owner-festival/editions/${editionId}`);
  });
});
