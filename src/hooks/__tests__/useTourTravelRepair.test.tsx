import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { useTourTravelRepair } from "@/hooks/useTourTravelRepair";
import {
  regenerateTourTravelLegs,
  syncTourMemberTravel,
} from "@/lib/api/tourTravel";

vi.mock("@/lib/api/tourTravel", () => ({
  regenerateTourTravelLegs: vi.fn(),
  syncTourMemberTravel: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

describe("useTourTravelRepair", () => {
  beforeEach(() => vi.clearAllMocks());

  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  );

  it("regenerates travel through the authoritative API", async () => {
    vi.mocked(regenerateTourTravelLegs).mockResolvedValue({
      tour_id: "tour-1",
      created: 2,
      existing: 0,
      already_repaired: false,
      request_id: "request-1",
    });

    const { result } = renderHook(() => useTourTravelRepair(), { wrapper });
    await result.current.regenerateTravelLegs.mutateAsync("tour-1");

    expect(regenerateTourTravelLegs).toHaveBeenCalledWith("tour-1", expect.stringMatching(/^[0-9a-f-]{36}$/i));
  });

  it("syncs member travel through the authoritative API", async () => {
    vi.mocked(syncTourMemberTravel).mockResolvedValue({
      tour_id: "tour-1",
      tour_name: "Summer Tour",
      created: 3,
      skipped_existing: 2,
      request_id: "request-2",
    });

    const { result } = renderHook(() => useTourTravelRepair(), { wrapper });
    await result.current.syncMemberTravel.mutateAsync("tour-1");

    expect(syncTourMemberTravel).toHaveBeenCalledWith("tour-1", expect.stringMatching(/^[0-9a-f-]{36}$/i));
  });
  it("retains separate repair and member-sync keys through failed requests", async () => {
    const legs = vi.mocked(regenerateTourTravelLegs);
    const members = vi.mocked(syncTourMemberTravel);
    legs.mockRejectedValueOnce(new Error("network lost")).mockImplementation(async (tourId, requestId) => ({
      tour_id: tourId, created: 2, existing: 0, already_repaired: false, request_id: requestId!,
    }));
    members.mockRejectedValueOnce(new Error("network lost")).mockImplementation(async (tourId, requestId) => ({
      tour_id: tourId, tour_name: "Summer Tour", created: 3, skipped_existing: 0, request_id: requestId!,
    }));
    const { result } = renderHook(() => useTourTravelRepair(), { wrapper });
    await act(async () => { await expect(result.current.regenerateTravelLegs.mutateAsync("tour-1")).rejects.toThrow("network lost"); });
    await act(async () => { await expect(result.current.syncMemberTravel.mutateAsync("tour-1")).rejects.toThrow("network lost"); });
    await act(async () => { await result.current.regenerateTravelLegs.mutateAsync("tour-1"); });
    await act(async () => { await result.current.syncMemberTravel.mutateAsync("tour-1"); });
    await act(async () => { await result.current.regenerateTravelLegs.mutateAsync("tour-1"); });
    await act(async () => { await result.current.syncMemberTravel.mutateAsync("tour-1"); });

    const legKey = legs.mock.calls[0][1];
    const memberKey = members.mock.calls[0][1];
    expect(legKey).toMatch(/^[0-9a-f-]{36}$/i);
    expect(memberKey).toMatch(/^[0-9a-f-]{36}$/i);
    expect(memberKey).not.toBe(legKey);
    expect(legs.mock.calls[1][1]).toBe(legKey);
    expect(members.mock.calls[1][1]).toBe(memberKey);
    expect(legs.mock.calls[2][1]).not.toBe(legKey);
    expect(members.mock.calls[2][1]).not.toBe(memberKey);
  });
});
