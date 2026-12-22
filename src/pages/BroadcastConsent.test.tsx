import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import BroadcastConsent from "./BroadcastConsent";

const state = vi.hoisted(() => ({ user: { id: "A" }, read: vi.fn(), save: vi.fn() }));
vi.mock("@/hooks/use-auth-context", () => ({ useAuth: () => state }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/features/top-of-the-pops/complianceApi", () => ({
  getMyTotpBroadcastConsent: state.read,
  setMyTotpBroadcastConsent: state.save,
}));
afterEach(() => { cleanup(); state.user.id = "A"; state.read.mockReset(); state.save.mockReset(); });

function page() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <MemoryRouter><QueryClientProvider client={client}><BroadcastConsent /></QueryClientProvider></MemoryRouter>;
  const result = render(tree());
  return () => result.rerender(tree());
}

it("keeps unknown permission distinct from denial and supports retry", async () => {
  state.read.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ granted: false });
  page();
  expect(screen.queryByText("Not given")).toBeNull();
  await screen.findByRole("alert");
  expect(screen.queryByRole("switch")).toBeNull();
  fireEvent.click(screen.getByText("Retry"));
  await screen.findByText("Not given");
  expect(state.save).not.toHaveBeenCalled();
});

it("uses one labelled switch and isolates account responses", async () => {
  state.read.mockResolvedValueOnce({ granted: false }).mockResolvedValue({ granted: false });
  state.save.mockResolvedValue({ granted: true });
  const refresh = page();
  fireEvent.click(await screen.findByRole("switch", { name: "Let my acts appear in published episodes" }));
  await screen.findByText("Permission given");
  expect(state.save).toHaveBeenCalledTimes(1);
  expect(state.save).toHaveBeenCalledWith(true);
  expect(screen.queryByText("Withdraw permission")).toBeNull();
  state.user.id = "B";
  refresh();
  expect(screen.queryByText("Permission given")).toBeNull();
  await screen.findByText("Not given");
  expect(state.read).toHaveBeenCalledTimes(2);
});
