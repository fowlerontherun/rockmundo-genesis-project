import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCheckInToFestival, useLeaveFestivalEarly } from "./useFestivalAttendance";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), active: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "a", userId: "account" }) }));
vi.mock("@/services/profileService", () => ({ getActiveProfile: mocks.active }));

it.each(["check-in", "leave"])("stops %s after a character switch", async action => {
  const client = new QueryClient();
  mocks.active.mockResolvedValueOnce({ id: "b" });
  const { result, unmount } = renderHook(() => {
    const checkIn = useCheckInToFestival();
    const leave = useLeaveFestivalEarly();
    return action === "check-in" ? checkIn : leave;
  }, { wrapper: ({children}) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await act(async () => {
    await expect(result.current.mutateAsync({ attendanceId: "old" })).rejects.toThrow(/character changed/);
  });
  expect(mocks.active).toHaveBeenCalledWith("account");
  expect(mocks.rpc).not.toHaveBeenCalled();
  unmount();
  client.clear();
});
