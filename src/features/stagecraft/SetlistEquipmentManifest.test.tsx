import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { SetlistEquipmentManifest } from "./SetlistEquipmentManifest";

const sync = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "account" }) }));
vi.mock("@/hooks/useEquipmentStore", () => ({ useCharacterEquipment: () => ({}) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: sync }, from: () => query },
}));
const query = {
  select: () => query, eq: () => query, gte: () => query, gt: () => query, lte: () => query,
  order: () => query, limit: () => query, maybeSingle: async () => ({ data: null }),
};

it("only subscribes to VIP updates while the packing preview is visible", () => {
  const client = new QueryClient();
  const view = render(<QueryClientProvider client={client}>
    <SetlistEquipmentManifest scope={{ profileId: "p", bandId: "b", setlistId: "s" }}
      rows={[]} originalSongIds={[]} name={id => id} />
  </QueryClientProvider>);
  const active = () => client.getQueryCache().find({ queryKey: ["vip-status", "account"] })?.isActive();
  expect(sync).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Preview equipment packing list"));
  expect(sync).toHaveBeenCalledWith("sync-vip-subscription");
  expect(active()).toBe(true);
  fireEvent.click(screen.getByText("Hide equipment packing list"));
  expect(active()).toBe(false);
  view.unmount();
  client.clear();
});
