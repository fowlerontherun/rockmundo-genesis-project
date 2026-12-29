import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import SocialActivityDetail from "@/pages/SocialActivityDetail";
import { categorizeSocialActivities, useActivityClock, useSocialActivities } from "./hooks";

const { from, rpc, character } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), character: { profileId: "guest" } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from, rpc } }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => character }));

const activity = {
  id: "coffee", activity_type: "coffee", title: "Before soundcheck", host_player_id: "host",
  description: null, band_id: null, status: "scheduled", start_at: "2035-01-01T00:00:00Z",
  end_at: "2035-01-01T00:30:00Z", duration_minutes: 30, estimated_cost: 12, cost_payer: "split",
  visibility: "participants_only", completed_at: null,
  social_activity_participants: [{ activity_id: "coffee", profile_id: "guest", response: "pending", attended: false }],
};
function fixture() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValueOnce({ data: [activity] }).mockResolvedValue({ data: [] }),
    maybeSingle: vi.fn().mockResolvedValue({ data: activity }),
    in: vi.fn().mockResolvedValue({ data: null, error: new Error("Names unavailable") }),
  };
  from.mockReturnValue(query);
  return { client, query };
}
afterEach(() => { character.profileId = "guest"; vi.useRealTimers(); vi.clearAllMocks(); });

describe("social invitation and host recovery", () => {
  it("scopes both lists before pagination and rejects a sibling character's rows", async () => {
    const { query, client } = fixture();
    character.profileId = "sibling";
    const hook = renderHook(useSocialActivities, { wrapper: ({ children }) =>
      <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await waitFor(() => expect(hook.result.current.data).toEqual([]));
    expect(query.eq).toHaveBeenCalledWith("mine.profile_id", "sibling");
    expect(query.eq).toHaveBeenCalledWith("status", "completed");
    expect(query.in).not.toHaveBeenCalled();
    hook.unmount();
    client.clear();
  });

  it("can respond from a deep link even when names are unavailable", async () => {
    const { query, client } = fixture();
    rpc.mockResolvedValue({ data: activity });
    const page = render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/social/activities/coffee"]}>
      <Routes><Route path="/social/activities/:activityId" element={<SocialActivityDetail />} /></Routes>
    </MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Accept invitation" }));
    expect(query.eq).toHaveBeenCalledWith("mine.profile_id", "guest");
    expect(query.select.mock.calls[0][0]).toContain("profile_id, response, attended");
    expect(query.select.mock.calls[0][0]).not.toMatch(/actual_cost|cancelled_at|invitation_status|attendance_status/);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("respond_social_activity_invitation",
      { p_activity_id: "coffee", p_response: "accepted" }));
    page.unmount();
    client.clear();
  });

  it("closes responses at start and enables host completion at the end without reloading", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(activity.start_at) - 1000);
    const hook = renderHook(() => {
      const now = useActivityClock([activity]);
      return { guest: categorizeSocialActivities([activity], "guest", now), host: categorizeSocialActivities([activity], "host", now) };
    });
    expect(hook.result.current.guest.invitations).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(hook.result.current.guest.invitations).toHaveLength(0);
    expect(hook.result.current.host.readyToComplete).toHaveLength(0);
    act(() => vi.advanceTimersByTime(30 * 60000));
    expect(hook.result.current.host.readyToComplete).toEqual([activity]);
    expect(hook.result.current.host.hosting).toEqual([]);
    hook.unmount();
  });
});

it("displays the saved outcome on a completed activity without offering another response", async () => {
  const { query, client } = fixture();
  query.maybeSingle.mockResolvedValueOnce({ data: { ...activity, status: "completed", quality: "enjoyable" } });
  const page = render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/social/activities/coffee"]}>
    <Routes><Route path="/social/activities/:activityId" element={<SocialActivityDetail />} /></Routes>
  </MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Outcome · enjoyable")).toBeVisible();
  expect(query.select.mock.calls[0][0]).toContain("quality");
  expect(screen.queryByRole("button", { name: /Accept invitation|Complete activity/ })).toBeNull();
  page.unmount();
  client.clear();
});

it("rejects missing, unfinished and unrelated responses but accepts the completed replay", async () => {
  const { completeSocialActivity, respondSocialActivity } = await import("./service");
  for (const data of [null, activity, { ...activity, id: "sibling", status: "completed" }]) {
    rpc.mockResolvedValueOnce({ data });
    await expect(completeSocialActivity(activity.id)).rejects.toThrow(/not confirmed/);
  }
  rpc.mockResolvedValueOnce({ data: activity });
  await expect(respondSocialActivity(activity.id, "cancelled")).rejects.toThrow(/not confirmed/);
  const receipt = { ...activity, status: "completed", quality: "great" };
  rpc.mockResolvedValueOnce({ data: receipt });
  await expect(completeSocialActivity(activity.id)).resolves.toEqual(receipt);
});
