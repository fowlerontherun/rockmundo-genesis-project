import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useBandContributions } from "./useBandContributions";

const session = vi.hoisted(() => ({ userId: "account", profileId: "a", isLoading: false }));
const db = vi.hoisted(() => ({
  select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(),
  is: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => session }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => db } }));

it("separates viewers without restricting the history to their own contributions", async () => {
  const events = [{ profile_id: "bandmate" }];
  db.maybeSingle.mockResolvedValue({ data: { viewer: [{ profile_id: "a" }], events }, error: null });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result, rerender, unmount } = renderHook(() => useBandContributions("band"), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.data).toEqual(events));
  expect(db.eq).toHaveBeenCalledWith("viewer.user_id", "account");
  expect(db.is).toHaveBeenCalledWith("events.voided_at", null);
  expect(db.limit).toHaveBeenCalledWith(50, { referencedTable: "events" });
  session.isLoading = true;
  rerender();
  expect(result.current.data).toBeUndefined();
  expect(db.maybeSingle).toHaveBeenCalledTimes(1);
  session.isLoading = false;
  session.profileId = "b";
  rerender();
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(db.eq).toHaveBeenCalledWith("viewer.profile_id", "b");
  expect(result.current.data).toBeUndefined();
  unmount();
  client.clear();
});
