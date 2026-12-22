import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import Agreements from "./index";

const state = vi.hoisted(() => ({ profileId: "first", rpc: vi.fn() }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => state }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: state.rpc } }));
afterEach(() => { cleanup(); state.rpc.mockReset(); state.profileId = "first"; });

function page() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <MemoryRouter><QueryClientProvider client={client}><Agreements /></QueryClientProvider></MemoryRouter>;
  const result = render(tree());
  return () => result.rerender(tree());
}

function offer(currencyCode?: string, escrow?: string) {
  return { data: { profileId: "first", contracts: [{
    id: "1", title: "Private offer", status: "offered", terms: { bandObligations: [] }, credits: [], deliverables: [],
    parties: [{ partyType: "profile", partyId: "first", status: "invited", paymentTerms: { fixedFeeMinor: 1234, currencyCode } }],
    escrows: escrow ? [{ payeeProfileId: "first", currencyCode: escrow }] : [],
  }] } };
}

it.each([
  ["eur", undefined, "EUR 12.34"],
  ["EUR", "GBP", "GBP 12.34"],
  [undefined, undefined, "12.34 (currency unavailable)"],
])("shows terms %s and escrow %s without guessing", async (code, escrow, label) => {
  state.rpc.mockResolvedValue(offer(code, escrow));
  page();
  expect(await screen.findByText(label!)).toBeTruthy();
  expect(screen.getByText("Accept obligations and split")).toBeTruthy();
});

it("clears previous offers immediately and rejects other characters' responses", async () => {
  state.rpc.mockResolvedValue(offer("USD"));
  const refresh = page();
  await screen.findByText("Private offer");
  state.profileId = "second";
  refresh();
  expect(screen.queryByText("Private offer")).toBeNull();
  await screen.findByText("Could not load agreements");
  expect(state.rpc).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Accept obligations and split")).toBeNull();
});

it("does not request private agreements without a character", () => {
  state.profileId = "";
  page();
  expect(screen.getByText("Active character unavailable")).toBeTruthy();
  expect(state.rpc).not.toHaveBeenCalled();
});
