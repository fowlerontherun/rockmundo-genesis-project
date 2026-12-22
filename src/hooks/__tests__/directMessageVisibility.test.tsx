import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { PropsWithChildren } from "react";
import { useDirectMessages } from "../useDirectMessages";

const session = vi.hoisted(() => ({ profileId: "A", userId: "account", remove: vi.fn() }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => session }));
vi.mock("@/services/profileService", () => ({ getActiveProfile: async () => ({ id: session.profileId }) }));
vi.mock("@/features/direct-messages/services/conversations", () => ({
  getConversationMessages: async () => { throw new Error("Membership revoked"); },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: session.remove },
}));
afterEach(() => { cleanup(); session.profileId = "A"; session.remove.mockClear(); });

function thread() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const key = ["direct-messages", "A", "room", "A"];
  client.setQueryData(key, {
    pages: [[{ id: "1", created_at: "2026-01-01", body: "Private" }]],
    pageParams: [null],
  });
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, key, ...renderHook(() => useDirectMessages("A", "group-room"), { wrapper }) };
}

it("reuses merged pages until a character switch and releases the hint channel", async () => {
  const { result, rerender } = thread();
  const messages = result.current.messages;
  expect(messages[0].body).toBe("Private");
  rerender();
  expect(result.current.messages).toBe(messages);
  session.profileId = "B";
  rerender();
  expect(result.current.messages).toEqual([]);
  expect(result.current.channelId).toBeNull();
  expect(result.current.conversationId).toBeNull();
  expect(session.remove).toHaveBeenCalledTimes(1);
  await expect(result.current.loadOlderMessages()).rejects.toThrow("Active character changed");
});

it("hides retained cached pages on failed membership refresh", async () => {
  const { result, client, key } = thread();
  expect(result.current.messages).toHaveLength(1);
  await client.invalidateQueries({ queryKey: key });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.messages).toEqual([]);
  expect(result.current.hasOlderMessages).toBe(false);
});
