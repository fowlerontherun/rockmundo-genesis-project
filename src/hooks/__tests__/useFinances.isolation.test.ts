import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useFinances } from "../useFinances";

const state = vi.hoisted(() => ({
  profile: { profileId: "a", isLoading: false, error: null as Error | null },
  query: { data: { profileId: "b", banking: { balance: 123 }, otherCurrencyBalances: [42] }, isLoading: false },
  options: vi.fn(),
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => state.profile }));
vi.mock("@/lib/api/financeCommandCenter", () => ({ fetchFinanceCommandCenter: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => {
    state.options(options);
    return state.query;
  },
}));

it("withholds all cached holdings during profile changes and verification failures", () => {
  const { result, rerender } = renderHook(() => useFinances());
  expect(result.current.error).toBeInstanceOf(Error);
  expect(result.current.profile).toBeNull();
  expect(result.current.banking).toBeNull();
  expect(result.current.otherCurrencyBalances).toEqual([]);
  state.profile.profileId = "b";
  state.profile.isLoading = true;
  rerender();
  expect(state.options).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  expect(result.current.banking).toBeNull();
  expect(result.current.isLoading).toBe(true);
  state.profile.isLoading = false;
  state.profile.error = new Error("Verification failed");
  rerender();
  expect(result.current.error).toBe(state.profile.error);
  expect(result.current.banking).toBeNull();
  expect(result.current.otherCurrencyBalances).toEqual([]);
});
