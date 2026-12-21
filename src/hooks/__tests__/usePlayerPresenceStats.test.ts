import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePlayerPresenceStats } from "../usePlayerPresenceStats";

const from = vi.hoisted(() => vi.fn(() => {
  const query = {
    select: () => query,
    is: () => query,
    gte: () => query,
    count: 42,
    error: null,
  };
  return query;
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("../useRealtimePresence", () => ({ useRealtimePresence: () => ({ onlineCount: 12 }) }));
vi.mock("../usePublicPresence", () => ({ usePublicPresence: () => ({ onlineCount: 3 }) }));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  from.mockClear();
});

it("loads only visible metrics for account access and all metrics for landing", async () => {
  const { result, rerender } = renderHook((playersOnly: boolean) =>
    usePlayerPresenceStats({ playersOnly, publicMode: true, refreshInterval: 0 }), { initialProps: true });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(from.mock.calls).toEqual([["profiles"]]);
  expect(result.current).toMatchObject({ totalPlayers: 42, onlinePlayers: 3, totalBands: null, newPlayersThisWeek: null });
  rerender(false);
  await waitFor(() => expect(result.current.totalBands).toBe(42));
  expect(from.mock.calls.slice(1)).toEqual([["profiles"], ["bands"], ["profiles"]]);
});

it("does not refresh a hidden account form", async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const view = renderHook(() => usePlayerPresenceStats({ playersOnly: true, refreshInterval: 45000 }));
  await act(() => vi.advanceTimersByTimeAsync(90000));
  expect(from).toHaveBeenCalledTimes(1);
  visibility.mockReturnValue("visible");
  await act(() => vi.advanceTimersByTimeAsync(45000));
  expect(from).toHaveBeenCalledTimes(2);
  view.unmount();
});
