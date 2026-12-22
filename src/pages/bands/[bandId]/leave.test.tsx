import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import BandLeavePage from "./leave";

const api = vi.hoisted(() => ({ membership: vi.fn(), rpc: vi.fn(), current: vi.fn() }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "user", profileId: "member" }) }));
vi.mock("@/services/profileService", () => ({ getActiveProfile: api.current }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: api.rpc, from: () => ({
    select() { return this; }, eq() { return this; }, or() { return this; }, maybeSingle: api.membership,
  }) },
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function mount(band = {}) {
  api.membership.mockResolvedValue({ data: {
    profile_id: "member", member_status: "active",
    band: { id: "band", name: "The Lights", leader_id: "other", status: "active", ...band },
  } });
  render(<MemoryRouter initialEntries={["/bands/band/leave"]}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Routes>
        <Route path="/bands/:bandId/leave" element={<BandLeavePage />} />
        <Route path="/band" element={<p>My bands</p>} />
      </Routes>
    </QueryClientProvider>
  </MemoryRouter>);
}

it("does not leave by opening or cancelling the review", async () => {
  mount();
  fireEvent.click(await screen.findByText("Leave band"));
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  fireEvent.click(screen.getByText("Stay in band"));
  expect(api.rpc).not.toHaveBeenCalled();
});

it("confirms exactly once through the atomic server RPC", async () => {
  api.current.mockResolvedValue({ id: "member" });
  api.rpc.mockResolvedValue({ data: true });
  mount();
  fireEvent.click(await screen.findByText("Leave band"));
  const confirm = screen.getByText("Confirm departure");
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await screen.findByText("My bands");
  expect(api.rpc).toHaveBeenCalledTimes(1);
  expect(api.rpc).toHaveBeenCalledWith("leave_band_atomic", { p_band_id: "band" });
});

it.each([
  [{ leader_id: "member" }, /Transfer leadership/],
  [{ is_solo_artist: true }, /Solo artists/],
  [{ status: "disbanded" }, /No active permanent/],
  [{ id: "other" }, /No active permanent/],
] as const)("does not expose departure for restricted memberships %j", async (band, message) => {
  mount(band);
  await screen.findByText(message);
  expect(screen.queryByText("Leave band")).toBeNull();
  expect(api.rpc).not.toHaveBeenCalled();
});

it("refuses to confirm a stale character", async () => {
  api.current.mockResolvedValue({ id: "sibling" });
  mount();
  fireEvent.click(await screen.findByText("Leave band"));
  fireEvent.click(screen.getByText("Confirm departure"));
  await screen.findByRole("alert");
  expect(api.rpc).not.toHaveBeenCalled();
});

it("keeps the player on review after server denial", async () => {
  api.current.mockResolvedValue({ id: "member" });
  api.rpc.mockResolvedValue({ data: false });
  mount();
  fireEvent.click(await screen.findByText("Leave band"));
  fireEvent.click(screen.getByText("Confirm departure"));
  await screen.findByRole("alert");
  expect(screen.queryByText("My bands")).toBeNull();
  await waitFor(() => expect(api.membership).toHaveBeenCalledTimes(2));
});
