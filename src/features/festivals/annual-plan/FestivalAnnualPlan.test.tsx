import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FestivalAnnualPlan as AnnualPlan } from "./model";
import { getFestivalAnnualPlan, saveFestivalAnnualPlan } from "./repository";
import { FestivalAnnualPlan } from "./FestivalAnnualPlan";

vi.mock("./repository", () => ({
  festivalAnnualPlanQueryKey: (companyId: string, editionId: string) => ["annual-plan", companyId, editionId],
  getFestivalAnnualPlan: vi.fn(),
  saveFestivalAnnualPlan: vi.fn(),
}));

const plan: AnnualPlan = {
  festivalCompanyId: "22222222-2222-4222-8222-222222222222",
  festivalEditionId: "33333333-3333-4333-8333-333333333333",
  editionYear: 2030,
  name: "Owner Festival",
  status: "draft",
  editable: true,
  version: 3,
  startsOn: "2030-06-10",
  endsOn: "2030-06-11",
  preferredMonth: 6,
  city: null,
  currencyCode: "GBP",
  siteType: "outdoor",
  festivalScale: "local",
  durationDays: 2,
  vibe: "community",
  environmentalPolicy: "green",
  marketingEmphasis: "community",
  expectedCapacity: 1000,
  estimatedOperatingCostMinor: 500000,
  planningStatus: "ready",
  readinessScore: 100,
  planningEffects: {},
  blockers: [
    { code: "festival_city_required", message: "Choose the Festival city." },
    { code: "festival_licence_capacity_exceeded", message: "The selected scale exceeds the active Festival licence capacity." },
  ],
  canWrite: true,
  updatedAt: null,
  cities: [{ id: "44444444-4444-4444-8444-444444444444", name: "London", country: "United Kingdom", timezone: "Europe/London" }],
  scales: [{ key: "local", displayName: "Local", description: "", minimumCapacity: 100, maximumCapacity: 2000, maximumDurationDays: 3, complexity: "small" }],
  siteTypes: [{ key: "outdoor", displayName: "Outdoor", description: "" }],
  vibes: [{ key: "community", displayName: "Community", description: "" }],
  environmentalPolicies: [{ key: "green", displayName: "Green", description: "" }],
  marketingEmphases: [{ key: "community", displayName: "Community", description: "", demandBasisPoints: 10000, costBasisPoints: 10000, reputationBasisPoints: 10000, localArtistBasisPoints: 5000 }],
};

const renderPlan = (override: Partial<AnnualPlan> = {}) => {
  vi.mocked(getFestivalAnnualPlan).mockResolvedValue({ ...plan, ...override });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FestivalAnnualPlan festivalCompanyId={plan.festivalCompanyId} editionId={plan.festivalEditionId} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
};

beforeEach(() => {
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  vi.clearAllMocks();
});

describe("annual Festival readiness checklist", () => {
  it("counts today as zero before noon UTC", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2030-06-10T06:00:00Z"));
    const { client } = renderPlan();
    try {
      expect(await screen.findByText("0 days")).toBeInTheDocument();
    } finally { now.mockRestore(); client.clear(); }
  });

  it("keeps unsaved dates across a conflicting refresh until explicitly discarded", async () => {
    const { client } = renderPlan();
    try {
      await screen.findByRole("button", { name: /Forest Folk/ });
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      const date = screen.getByLabelText("Start date");
      fireEvent.change(date, { target: { value: "2030-07-12" } });
      client.setQueryData(["annual-plan", plan.festivalCompanyId, plan.festivalEditionId],
        { ...plan, version: 4, startsOn: "2030-08-10" });
      const discard = await screen.findByRole("button", { name: "Discard edits and reload" });
      expect(date).toHaveValue("2030-07-12");
      expect(date).toBeDisabled();
      fireEvent.click(discard);
      expect(date).toHaveValue("2030-08-10");
      expect(date).toBeEnabled();
    } finally { client.clear(); }
  });

  it("shows only the current step and prevents jumping straight to review", async () => {
    const { client } = renderPlan();
    try {
      expect(await screen.findByRole("button", { name: /Forest Folk/ })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /5 Review/ })).toBeDisabled();
      expect(screen.queryByLabelText("Start date")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.getByLabelText("Start date")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.getByText("Size")).toBeInTheDocument();
    } finally { client.clear(); }
  });

  it("saves selected edition branding with the annual plan and its original version", async () => {
    const { client } = renderPlan({ blockers: [] });
    vi.mocked(saveFestivalAnnualPlan).mockResolvedValue({ ...plan, blockers: [], branding: { theme: "forest", motif: "sunburst", version: 1 } });
    try {
      fireEvent.click(await screen.findByRole("button", { name: /Forest Folk/ }));
      fireEvent.click(screen.getByRole("button", { name: "Sunburst" }));
      for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Next" }));
      fireEvent.click(screen.getByRole("button", { name: "Save Festival choices" }));
      await waitFor(() => expect(saveFestivalAnnualPlan).toHaveBeenCalledWith(expect.objectContaining({
        festivalCompanyId: plan.festivalCompanyId,
        festivalEditionId: plan.festivalEditionId,
        expectedVersion: 3,
        branding: { theme: "forest", motif: "sunburst", version: 0 },
        plan: expect.objectContaining({ startsOn: "2030-06-10", durationDays: 2 }),
      })));
      await waitFor(() => expect(screen.getByRole("button", { name: "Festival choices saved" })).toBeDisabled());
    } finally { client.clear(); }
  });
  it("shows canonical blockers even if a stale score says 100%, and opens the right form", async () => {
    const { client } = renderPlan();
    try {
      await screen.findByRole("button", { name: /Forest Folk/ });
      for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByText("Choose the Festival city.")).toBeInTheDocument();
      expect(screen.getByText(/100% · Action required/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Review capacity licence" })).toHaveAttribute(
        "href", `/festival-company/${plan.festivalCompanyId}/upgrades`,
      );
      fireEvent.click(screen.getByRole("button", { name: "Choose city" }));
      expect(screen.getByLabelText("Start date")).toBeInTheDocument();
      await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    } finally { client.clear(); }
  });

  it("does not offer disabled editing controls on a locked edition", async () => {
    const { client } = renderPlan({ editable: false, canWrite: false });
    try {
      await screen.findByRole("button", { name: /Forest Folk/ });
      for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByText("Choose the Festival city.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Choose city" })).toBeDisabled();
      expect(screen.getByText(/planning choices are locked/i)).toBeInTheDocument();
    } finally { client.clear(); }
  });
});

it("focuses the edition summary for an unfamiliar blocker", async () => {
  const { client } = renderPlan({ blockers: [{ code: "future_validation_rule", message: "Review choices" }] });
  try {
    await screen.findByRole("button", { name: /Forest Folk/ });
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Review the plan" }));
    expect(screen.getByRole("region", { name: "Festival choices summary" })).toHaveFocus();
  } finally { client.clear(); }
});
