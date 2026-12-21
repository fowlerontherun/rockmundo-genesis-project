import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useRadioStations } from "../useRadioStations";

const mocks = vi.hoisted(() => ({
  active: { userId: "account", profileId: "first", isLoading: false },
  query: vi.fn(),
  eq: vi.fn().mockReturnThis(),
}));
vi.mock("../useActiveProfile", () => ({ useActiveProfile: () => mocks.active }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({}),
  useMutation: () => ({}),
  useQuery: (options: unknown) => {
    mocks.query(options);
    return { data: [{ id: "cached" }] };
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: mocks.eq, order: () => ({ data: [] }) }) }) },
}));

it("filters personal submissions by character and hides cached rows during a switch", async () => {
  const view = renderHook(useRadioStations);
  const query = () => mocks.query.mock.calls.at(-1)![0];
  await query().queryFn();
  expect(mocks.eq).toHaveBeenCalledWith("profile_id", "first");
  const key = query().queryKey;
  mocks.active.isLoading = true;
  view.rerender();
  expect(query().enabled).toBe(false);
  expect(view.result.current.mySubmissions).toEqual([]);
  mocks.active = { ...mocks.active, profileId: "second", isLoading: false };
  view.rerender();
  expect(query().queryKey).not.toEqual(key);
  await query().queryFn();
  expect(mocks.eq).toHaveBeenLastCalledWith("profile_id", "second");
});
