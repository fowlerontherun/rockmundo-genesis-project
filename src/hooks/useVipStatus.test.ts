import { afterEach, expect, it, vi } from "vitest";
import { useVipStatus, type VipStatus } from "./useVipStatus";

const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: db.from, functions: { invoke: vi.fn() } },
}));
vi.mock("./useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "account" }) }));
vi.mock("@tanstack/react-query", () => ({ useQuery: (options: unknown) => options }));

afterEach(() => { vi.useRealTimers(); });

it("filters by the current membership window before limiting renewals", async () => {
  const now = "2026-06-01T00:00:00.000Z";
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now));
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    lte: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
  db.from.mockReturnValue(query);
  const options = useVipStatus() as unknown as { queryFn: () => Promise<VipStatus> };
  expect((await options.queryFn()).isVip).toBe(false);
  expect(query.eq).toHaveBeenCalledWith("user_id", "account");
  expect(query.eq).toHaveBeenCalledWith("status", "active");
  expect(query.lte).toHaveBeenCalledWith("starts_at", now);
  expect(query.gt).toHaveBeenCalledWith("expires_at", now);
  expect(query.gt.mock.invocationCallOrder[0]).toBeLessThan(query.limit.mock.invocationCallOrder[0]);
});
