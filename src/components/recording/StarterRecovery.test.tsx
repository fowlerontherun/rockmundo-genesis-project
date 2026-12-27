import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { GettingStartedPanel } from "@/components/dashboard/GettingStartedPanel";
import { FirstSongRecordingShortcut } from "./FirstSongRecordingShortcut";

const rpc = vi.hoisted(() => vi.fn());
const query = { eq: () => query, single: async () => ({ data: { id: "debut" } }), order: async () => ({ data: [{ id: "s", city_id: "city", name: "Studio A" }] }) };
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from: () => ({ select: () => query }) } }));
vi.mock("./SessionConfigurator", () => ({ SessionConfigurator: () => null }));
vi.mock("@/features/player-discovery/MusicalProfileSetup", () => ({ MusicalProfileSetup: () => null }));

it.each(["dashboard", "studio"])("recovers a failed %s reward refresh without offering a stale pass", async surface => {
  const client = new QueryClient();
  const profile = { id: "solo", level: 1, display_name: "Lee", age: 22 };
  client.setQueryData(["getting-started", "account", profile.id], {
    skillRows: 1, projectCount: 1, songCount: 1, recordingCount: 0, activityCount: 1, bandCount: 0,
  });
  const starter = { eligible: true, writingComplete: true, songId: "debut", songTitle: "Debut", passAvailable: true };
  client.setQueryData(["first-song-starter-rewards", profile.id], starter);
  rpc.mockReset().mockResolvedValueOnce({ error: { code: "offline" } })
    .mockResolvedValueOnce({ data: { ...starter, passAvailable: false, passUsed: true } });
  const view = render(<QueryClientProvider client={client}><MemoryRouter>
    {surface === "dashboard"
      ? <GettingStartedPanel profile={profile} userId="account" />
      : <FirstSongRecordingShortcut profileId={profile.id} userId="account" currentCityId="city" />}
  </MemoryRouter></QueryClientProvider>);
  const retry = await screen.findByRole("button", { name: "Retry starter rewards" });
  expect(screen.queryByText(/Book (your )?free recording/i)).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByText(/Pass (used|redeemed)/i)).toBeVisible();
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc).toHaveBeenLastCalledWith("get_first_song_starter_rewards", { p_profile_id: profile.id });
  view.unmount();
  client.clear();
});

it("stops studio selection if another session spends the pass", async () => {
  const client = new QueryClient();
  const starter = { eligible: true, songId: "debut", passAvailable: true };
  rpc.mockReset().mockResolvedValue({ data: starter });
  const view = render(<QueryClientProvider client={client}><MemoryRouter>
    <FirstSongRecordingShortcut profileId="solo" userId="account" currentCityId="city" />
  </MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByText("Book free recording"));
  expect(await screen.findByText("Studio A")).toBeVisible();
  client.setQueryData(["first-song-starter-rewards", "solo"], { ...starter, passAvailable: false, passUsed: true });
  const back = await screen.findByText("Return to sessions");
  expect(screen.queryByText("Studio A")).toBeNull();
  fireEvent.click(back);
  expect(await screen.findByText(/Pass used/)).toBeVisible();
  view.unmount();
  client.clear();
});
