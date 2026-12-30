import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi, beforeEach } from "vitest";
import { useJamSessions } from "../useJamSessions";

const api = vi.hoisted(() => ({
  toast: vi.fn(), invoke: vi.fn(), single: vi.fn(), eq: vi.fn(), in: vi.fn(),
  update: vi.fn(), select: vi.fn(), order: vi.fn(),
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "character" }) }));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: api.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => api, functions: api } }));

beforeEach(() => {
  vi.resetAllMocks();
  for (const method of [api.eq, api.in, api.update, api.select]) method.mockReturnValue(api);
  api.order.mockResolvedValue({ data: [] });
});

function lobby() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderHook(useJamSessions, { wrapper: ({ children }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}
const request = { sessionId: "jam", participants: [] };
const receipt = { success: true, session_id: "jam", total_xp_awarded: 12,
  outcomes: [{ participant_id: "character", xp_earned: 7 }, { participant_id: "friend", xp_earned: 5 }] };

it("starts a waiting jam as host and reports reconciled group XP", async () => {
  const { result } = lobby();
  api.single.mockResolvedValue({ data: { id: "jam", status: "active" } });
  act(() => result.current.startSession("jam"));
  await waitFor(() => expect(api.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Session started!" })));
  expect(api.eq).toHaveBeenCalledWith("host_id", "character");
  expect(api.in).toHaveBeenCalledWith("status", ["waiting"]);
  api.invoke.mockResolvedValue({ data: receipt });
  act(() => result.current.completeSession(request));
  await waitFor(() => expect(result.current.lastResults).toEqual(receipt));
});

it.each(["startSession", "cancelSession"] as const)("rejects zero-row %s updates", async action => {
  api.single.mockResolvedValue({ data: null, error: null });
  const { result } = lobby();
  act(() => result.current[action]("jam"));
  await waitFor(() => expect(api.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })));
  expect(api.eq).toHaveBeenCalledWith("host_id", "character");
});

it.each([null, { ...receipt, success: false }, { ...receipt, session_id: "other" },
  { ...receipt, total_xp_awarded: 5 }, { ...receipt, outcomes: [{ participant_id: "other", xp_earned: 12 }] },
  { ...receipt, total_xp_awarded: 14, outcomes: [receipt.outcomes[0], receipt.outcomes[0]] },
])("rejects incomplete or inconsistent receipt %#", async data => {
  api.invoke.mockResolvedValue({ data });
  const { result } = lobby();
  act(() => result.current.completeSession(request));
  await waitFor(() => expect(api.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })));
  expect(result.current.lastResults).toBeNull();
});

it("suppresses late receipts after the character lobby unmounts", async () => {
  let resolve!: (value: unknown) => void;
  api.invoke.mockReturnValue(new Promise(done => { resolve = done; }));
  const { result, unmount } = lobby();
  act(() => result.current.completeSession(request));
  await waitFor(() => expect(api.invoke).toHaveBeenCalled());
  unmount();
  await act(async () => { resolve({ data: receipt }); });
  expect(api.toast).not.toHaveBeenCalled();
});

it("distinguishes a failed lobby from an empty lobby and recovers on retry", async () => {
  api.order.mockResolvedValueOnce({ error: new Error("offline") });
  const { result } = lobby();
  await waitFor(() => expect(result.current.isError).toBe(true));
  await act(async () => { await result.current.refetch(); });
  await waitFor(() => expect(result.current.isError).toBe(false));
  expect(result.current.activeSessions).toEqual([]);
});
