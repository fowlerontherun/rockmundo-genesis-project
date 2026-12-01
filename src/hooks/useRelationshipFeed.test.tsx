import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRelationshipFeed } from "./useRelationshipFeed";

const mock = vi.hoisted(() => ({ logError: false, profileError: false }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "character-a" }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => ({
    select: () => ({
      eq: () => ({ order: () => ({ limit: async () => mock.logError
        ? { data: null, error: new Error("XP log unavailable") }
        : { data: [{ id: "log-1", other_profile_id: "friend-a", action_type: "jam", xp_awarded: 5, skill_xp_awarded: 0, skill_slug: null, created_at: "2026-12-01T00:00:00Z" }], error: null } }) }),
      in: async () => table === "profiles" && mock.profileError
        ? { data: null, error: new Error("Profiles unavailable") }
        : { data: [{ id: "friend-a", display_name: "Friend A", username: "friend-a" }], error: null },
    }),
  }),
} }));

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("relationship feed availability", () => {
  beforeEach(() => { mock.logError = false; mock.profileError = false; });

  it("does not misreport a failed XP log query as no interactions", async () => {
    mock.logError = true;
    const { result } = renderHook(() => useRelationshipFeed(5), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it("surfaces a failed profile lookup and can load a valid interaction", async () => {
    mock.profileError = true;
    const first = renderHook(() => useRelationshipFeed(5), { wrapper: createWrapper() });
    await waitFor(() => expect(first.result.current.isError).toBe(true));
    first.unmount();
    mock.profileError = false;
    const second = renderHook(() => useRelationshipFeed(5), { wrapper: createWrapper() });
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
    expect(second.result.current.data?.[0].other_display_name).toBe("Friend A");
  });
});
