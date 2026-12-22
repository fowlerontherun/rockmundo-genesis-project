import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import BandAgreementsDashboard from "./index";

const state = vi.hoisted(() => ({ profileId: "manager", rpc: vi.fn(), search: vi.fn() }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => state }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: state.rpc } }));
vi.mock("@/services/publicProfileSearch", () => ({ searchPublicProfiles: state.search }));
afterEach(() => { cleanup(); state.profileId = "manager"; vi.resetAllMocks(); });

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <MemoryRouter initialEntries={["/bands/band/agreements"]}>
    <QueryClientProvider client={client}><Routes>
      <Route path="/bands/:bandId/agreements" element={<BandAgreementsDashboard />} />
    </Routes></QueryClientProvider>
  </MemoryRouter>;
  const view = render(tree());
  return () => view.rerender(tree());
}

function response(profileId = "manager", bandId = "band") {
  return { data: {
    permissions: { profileId, canManage: profileId === "manager" },
    sources: { recordingSessions: [] },
    contracts: [{
      id: "offer", bandId, title: "Demo track", status: "offered", collaborationType: "session_musician",
      terms: { bandRoyaltyBasisPoints: 9000 },
      parties: [{ partyType: "profile", partyId: "first", paymentTerms: { currencyCode: "EUR" } }],
      credits: ["first", "second", "third"].map(id => ({
        id, profileId: id, username: id, royaltyBasisPoints: 100, fixedFeeMinor: 1234, obligations: [],
      })),
      escrows: [{ payeeProfileId: "second", currencyCode: "GBP" }],
    }],
  } };
}

it("uses only the credited musician's escrow or terms, never a guessed dollar amount", async () => {
  state.rpc.mockResolvedValue(response("member"));
  state.profileId = "member";
  setup();
  await screen.findByText(/EUR 12.34/);
  expect(screen.getByText(/GBP 12.34/)).toBeTruthy();
  expect(screen.getByText(/12.34 \(currency unavailable\)/)).toBeTruthy();
  expect(screen.queryByText("Cancel offer")).toBeNull();
  expect(screen.queryByText("Create and fund offer")).toBeNull();
});

it("drops management controls on character switch even if the server returns a stale profile", async () => {
  state.rpc.mockResolvedValue(response());
  const refresh = setup();
  await screen.findByText("Cancel offer");
  state.profileId = "member";
  refresh();
  expect(screen.queryByText("Demo track")).toBeNull();
  expect(screen.queryByText("Cancel offer")).toBeNull();
  await screen.findByRole("alert");
  expect(state.rpc).toHaveBeenCalledTimes(2);
});

it("rejects rows belonging to another band", async () => {
  state.rpc.mockResolvedValue(response("manager", "other"));
  setup();
  await screen.findByRole("alert");
  expect(screen.queryByText("Demo track")).toBeNull();
});

it("flags fractional minor units and retries failed musician searches", async () => {
  state.rpc.mockResolvedValue(response());
  state.search.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
  setup();
  const input = await screen.findByLabelText(/Fixed fee/);
  fireEvent.change(input, { target: { value: "20.009" } });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  fireEvent.change(input, { target: { value: "20.01" } });
  expect(input.getAttribute("aria-invalid")).toBe("false");
  fireEvent.change(screen.getByLabelText("Search musicians"), { target: { value: "Alex" } });
  fireEvent.click(screen.getByText("Search"));
  fireEvent.click(await screen.findByText("Retry"));
  await screen.findByText("No other musicians found.");
  expect(state.search).toHaveBeenCalledWith("Alex", "manager", 10);
  expect(state.rpc).toHaveBeenCalledTimes(1);
});
