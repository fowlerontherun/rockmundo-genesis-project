import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useMobileChartPositions } from "./useMobileChartPositions";
const { calls } = vi.hoisted(() => ({ calls: [] as { table: string; filters: Record<string, unknown>; range?: number[] }[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const call = { table, filters: {} as Record<string, unknown>, range: undefined as number[] | undefined }; calls.push(call);
  const result = () => {
    if (table === "songs") return { data: call.range?.[0] === 0 ? Array.from({ length: 500 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}` })) : [{ id: "s500", title: "Last Song" }], error: null };
    const type = call.filters.chart_type;
    if (!call.filters.chart_date) return { data: type === "combined" ? { chart_date: "2026-12-19" } : type === "streaming" ? { chart_date: "2026-12-18" } : null, error: null };
    return { data: (call.filters.song_id as string[]).includes("s500") ? [{ id: String(type), song_id: "s500", chart_type: type, rank: 3, trend: "new", trend_change: 0, weeks_on_chart: 1 }] : [], error: null };
  };
  const q = { select: () => q, eq: (key: string, value: unknown) => { call.filters[key] = value; return q; }, in: (key: string, value: unknown) => { call.filters[key] = value; return q; }, order: () => q, range: (a: number, b: number) => { call.range = [a, b]; return q; }, limit: () => q, maybeSingle: () => Promise.resolve(result()), then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve) };
  return q;
} } }));
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
describe("phone chart queries", () => {
  it("paginates all songs and uses each chart's own latest date in the selected region", async () => {
    calls.length = 0;
    const { result } = renderHook(() => useMobileChartPositions("band1", "United Kingdom"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.songCount).toBe(501);
    expect(result.current.data?.titles.s500).toBe("Last Song");
    expect(result.current.data?.chartDates).toMatchObject({ combined: "2026-12-19", streaming: "2026-12-18", radio_airplay: null });
    expect(result.current.data?.rows.map(row => row.chart_type)).toEqual(["combined", "streaming"]);
    expect(calls.filter(call => call.table === "songs").map(call => call.range)).toEqual([[0, 499], [500, 999]]);
    expect(calls.filter(call => call.table === "chart_entries").every(call => call.filters.country === "United Kingdom")).toBe(true);
    expect(calls.filter(call => call.filters.chart_date && call.filters.chart_type === "streaming").every(call => call.filters.chart_date === "2026-12-18")).toBe(true);
  });
  it("does not query without an active band", () => {
    calls.length = 0;
    const { result } = renderHook(() => useMobileChartPositions(null, "all"), { wrapper });
    expect(result.current.fetchStatus).toBe("idle"); expect(calls).toHaveLength(0);
  });
});
