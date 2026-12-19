import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { panelValue, useCompanySectionCounts, useDashboardSectionData } from "../useSectionPanelData";

const mock = vi.hoisted(() => ({ from: vi.fn(), calls: [] as { table: string; filters: unknown[][]; select?: unknown[] }[], fail: "", count: 1234, lifestyle: null as null | { travel_comfort: string; partying_intensity: string } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mock.from } }));

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  mock.from.mockClear();
  mock.calls = []; mock.fail = ""; mock.count = 1234; mock.lifestyle = null;
  mock.from.mockImplementation((table: string) => {
    const call = { table, filters: [] as unknown[][], select: [] as unknown[] }; mock.calls.push(call);
    const result = () => ({ count: mock.count, data: table === "player_behavior_settings" ? mock.lifestyle : null, error: table === mock.fail ? new Error("Denied") : null });
    const chain: Record<string, unknown> = { then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve) };
    chain.select = (...args: unknown[]) => { call.select = args; return chain; };
    for (const method of ["eq", "filter", "in", "lt", "gt", "not"]) {
      chain[method] = (...args: unknown[]) => { call.filters.push([method, ...args]); return chain; };
    }
    chain.maybeSingle = () => Promise.resolve(result());
    return chain;
  });
});

describe("data-rich section panels", () => {
  it("counts company rows exactly without downloading lists, scoped to the selected company", async () => {
    const { result } = renderHook(() => useCompanySectionCounts("company-one"), { wrapper });
    await waitFor(() => expect(result.current.contracts.isSuccess).toBe(true));
    expect(panelValue(result.current.contracts, "active contracts")).toBe("1,234 active contracts");
    expect(mock.calls).toHaveLength(8);
    for (const call of mock.calls) {
      expect(call.select).toEqual(["id", { count: "exact", head: true }]);
      expect(call.filters).toContainEqual(["eq", "company_id", "company-one"]);
    }
    expect(mock.calls.find(c => c.table === "company_service_contracts")?.filters).toContainEqual(["filter", "status", "eq", "active"]);
    expect(mock.calls.find(c => c.table === "company_news_events")?.filters).toContainEqual(["filter", "is_hidden", "eq", false]);
    for (const table of ["company_inventory", "company_services"]) expect(mock.calls.find(c => c.table === table)?.filters).toContainEqual(["filter", "is_active", "eq", true]);
  });

  it("keeps a failed metric unavailable without hiding other company metrics", async () => {
    mock.fail = "company_service_contracts";
    const { result } = renderHook(() => useCompanySectionCounts("company-one"), { wrapper });
    await waitFor(() => expect(result.current.contracts.isError).toBe(true));
    expect(panelValue(result.current.contracts, "contracts")).toBe("Unavailable");
    expect(panelValue(result.current.events, "events")).toBe("1,234 events");
  });

  it("distinguishes genuine zero totals from loading and missing data", () => {
    expect(panelValue({ isError: false, isPending: false, data: 0 }, "goals")).toBe("0 goals");
    expect(panelValue({ isError: false, isPending: true }, "goals")).toBe("Loading…");
    expect(panelValue({ isError: false, isPending: false, data: null }, "goals")).toBe("Unavailable");
  });

  it("scopes dashboard summaries to the character and includes activities overlapping today", async () => {
    const { result, rerender } = renderHook(({ id }) => useDashboardSectionData(id), { initialProps: { id: "character-one" }, wrapper });
    await waitFor(() => expect(result.current.schedule.isSuccess).toBe(true));
    for (const call of mock.calls) expect(call.filters).toContainEqual(["eq", "profile_id", "character-one"]);
    const schedule = mock.calls.find(c => c.table === "player_scheduled_activities")!;
    expect(schedule.filters).toContainEqual(["in", "status", ["scheduled", "in_progress"]]);
    expect(schedule.filters.some(f => f[0] === "lt" && f[1] === "scheduled_start")).toBe(true);
    expect(schedule.filters.some(f => f[0] === "gt" && f[1] === "scheduled_end")).toBe(true);
    expect(mock.calls.find(c => c.table === "player_achievements")?.filters).toContainEqual(["not", "unlocked_at", "is", null]);
    mock.count = 7; rerender({ id: "character-two" });
    await waitFor(() => expect(result.current.schedule.data).toBe(7));
    expect(mock.calls.filter(c => c.filters.some(f => f[2] === "character-two"))).toHaveLength(3);
  });

  it("does not query without a selected character or company", () => {
    renderHook(() => { useCompanySectionCounts(); useDashboardSectionData(); }, { wrapper });
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("refreshes mounted counts when existing section writers invalidate their keys", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const stableWrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useCompanySectionCounts("company-one"), { wrapper: stableWrapper });
    await waitFor(() => expect(result.current.operations.data).toBe(1234));
    mock.count = 2;
    await client.invalidateQueries({ queryKey: ["company-inventory", "company-one"] });
    await waitFor(() => expect(result.current.operations.data).toBe(2));
    expect(result.current.services.data).toBe(1234);
    for (const prefix of ["company-services", "company-vacancies", "company-shareholders", "company-service-contracts", "company-events", "company-news", "company-goals"]) {
      await client.invalidateQueries({ queryKey: [prefix, "company-one"] });
    }
    await waitFor(() => expect(Object.values(result.current).every(query => query.data === 2)).toBe(true));
  });

  it("refreshes saved lifestyle and dashboard totals through their section invalidations", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const stableWrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    mock.lifestyle = { travel_comfort: "budget", partying_intensity: "light" };
    const { result } = renderHook(() => useDashboardSectionData("character-one"), { wrapper: stableWrapper });
    await waitFor(() => expect(result.current.lifestyle.data?.partying_intensity).toBe("light"));
    mock.lifestyle = { travel_comfort: "luxury", partying_intensity: "heavy" }; mock.count = 4;
    await client.invalidateQueries({ queryKey: ["behavior-settings", "character-one", "section-summary"] });
    await client.invalidateQueries({ queryKey: ["scheduled-activities"] });
    await client.invalidateQueries({ queryKey: ["player-achievements", "character-one"] });
    await waitFor(() => expect(result.current.lifestyle.data?.partying_intensity).toBe("heavy"));
    expect(result.current.schedule.data).toBe(4);
    expect(result.current.achievements.data).toBe(4);
  });
});