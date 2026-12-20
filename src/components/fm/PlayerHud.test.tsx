import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PlayerHud } from "./PlayerHud";
import { CareerSummary } from "./CareerSummary";
import { CareerContext, useCareerDisplay } from "@/features/progression/useCareerDisplay";
import { CareerLevelIndicator } from "@/features/progression/CareerLevelIndicator";
import { localTime, money, personalBank } from "./playerStatus";
import type { FinanceCommandCenter } from "@/lib/api/financeCommandCenter";

const state = vi.hoisted(() => ({
  id: "a", gameId: "a", city: "London", error: "", loading: false,
  cash: 4500, finance: vi.fn(), rpc: vi.fn(), celebrate: vi.fn(),
}));
vi.mock("@/config/uiV2", () => ({ uiV2Class: "rm-ui-v2" }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({
  profileId: state.id, userId: "account", profile: { id: state.id, level: 1 },
}) }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => ({
  profile: { id: state.gameId, current_city_id: state.city, health: 12, energy: 27, mood: 75, fame: 0 },
  currentCity: { id: state.city, name: state.city, timezone: "UTC" },
  xpWallet: { profile_id: "a", attribute_points_balance: 21 },
  error: state.error, loading: state.loading,
}) }));
vi.mock("@/hooks/useFinancialHistory", () => ({ useCashAccount: () => ({
  data: { available_balance_minor: state.cash, default_currency_code: "USD" },
}) }));
vi.mock("@/lib/api/financeCommandCenter", () => ({ fetchFinanceCommandCenter: state.finance }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: state.rpc } }));
vi.mock("sonner", () => ({ toast: { success: state.celebrate } }));

const snapshot = (profileId: string, balanceMinor = 5678) => ({
  profileId, banking: { accounts: [{ balanceMinor, currencyCode: "USD" }] },
  bands: [{ balanceMinor: 999999 }], summary: { personalAccountsMinor: 777777 },
}) as unknown as FinanceCommandCenter;

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  Object.assign(state, { id: "a", gameId: "a", city: "London", cash: 4500, error: "", loading: false });
  state.finance.mockResolvedValue(snapshot("a"));
});
afterEach(() => { cleanup(); client.clear(); vi.clearAllMocks(); });

function view(mobile = false) {
  return <QueryClientProvider client={client}><MemoryRouter>
    <PlayerHud profileId={state.id} mobile={mobile} key={state.id} />
  </MemoryRouter></QueryClientProvider>;
}

describe("profile-scoped HUD", () => {
  it("shows warning labels, destinations and valid zeroes", async () => {
    render(view());
    expect(screen.getByRole("link", { name: /Health.*Critical/ })).toHaveAttribute("href", "/wellness");
    expect(screen.getByRole("link", { name: /Energy.*27\/100.*Low/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Fame.*0/ })).toHaveAttribute("href", "/statistics");
    expect(await screen.findByText("$56.78")).toBeTruthy();
    expect(state.finance).toHaveBeenCalledTimes(1);
  });

  it("discards stale city, wallet, bank and AP while switching characters", async () => {
    const ui = render(view());
    await screen.findByText("$56.78");
    state.id = "b";
    ui.rerender(view());
    expect(screen.queryByText("London")).toBeNull();
    expect(screen.queryByText("$45.00")).toBeNull();
    expect(screen.queryByText("$56.78")).toBeNull();
    state.gameId = "b";
    state.city = "Paris";
    state.cash = 0;
    ui.rerender(view());
    expect(await screen.findByText("Paris")).toBeTruthy();
    expect(screen.queryByText("21")).toBeNull();
    expect(screen.getByText("$0.00")).toBeTruthy();
    await waitFor(() => expect(state.finance).toHaveBeenCalledWith(250, "b"));
    expect(screen.queryByText("$56.78")).toBeNull();
  });

  it("updates after a transaction and travel without remounting", async () => {
    const ui = render(view());
    await screen.findByText("$56.78");
    client.setQueryData(["finance-command-center", "a"], snapshot("a", 10000));
    state.cash = 178; state.city = "Paris";
    ui.rerender(view());
    expect(await screen.findByText("$100.00")).toBeTruthy();
    expect(screen.getByText("$1.78")).toBeTruthy();
    expect(screen.getByText("Paris")).toBeTruthy();
  });

  it("defers secondary mobile data until expansion", async () => {
    render(view(true));
    expect(state.finance).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "More player stats" }));
    expect(await screen.findByText("$56.78")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Health/ })).toHaveAttribute("href", "/mobile/health");
  });

  it("handles loading, errors and missing values without invented balances", async () => {
    state.loading = true;
    const ui = render(view());
    expect(screen.getByRole("status")).toHaveTextContent(/Loading/);
    state.loading = false; state.error = "offline";
    ui.rerender(view());
    expect(screen.getByRole("status")).toHaveTextContent(/Unavailable/);
    expect(state.finance).not.toHaveBeenCalled();
    expect(personalBank(snapshot("other"), "a")).toBeNull();
    expect(money(null, "USD")).toBeNull();
    expect(localTime(new Date(), "invalid")).toBeNull();
  });
});

function Career() {
  const { career } = useCareerDisplay();
  return <CareerContext.Provider value={career}>
    <CareerLevelIndicator /><CareerSummary key={state.id} />
  </CareerContext.Provider>;
}

it("uses one career display query, announces XP gains, and celebrates the cap once", async () => {
  const data = { enabled: true, level: 1, total_xp: 0, level_start_xp: 0, next_level_xp: 100 };
  state.rpc.mockResolvedValue({ data });
  render(<QueryClientProvider client={client}><MemoryRouter><Career /></MemoryRouter></QueryClientProvider>);
  await screen.findByText("0 / 100 XP");
  expect(state.rpc).toHaveBeenCalledTimes(1);
  const key = ["career-level-display", "account", "a"];
  client.setQueryData(key, { ...data, total_xp: 35 });
  expect(await screen.findByText("+35 XP")).toBeTruthy();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "35");
  client.setQueryData(key, { ...data, level: 100, total_xp: 900000, next_level_xp: null });
  expect(await screen.findByText("Maximum level")).toBeTruthy();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  await waitFor(() => expect(state.celebrate).toHaveBeenCalledTimes(1));
  expect(state.rpc).toHaveBeenCalledTimes(1);
});
