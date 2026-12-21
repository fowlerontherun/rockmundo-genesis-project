import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEquipPlayerEquipment } from "./usePlayerEquipmentMutations";

const { from, active } = vi.hoisted(() => ({ from: vi.fn(), active: { profileId: "artist-a" } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => active }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => ({ addActivity: vi.fn() }) }));

it("targets owned catalog and crafted gear after switching and rejects missing items", async () => {
  const query = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { id: "item", is_equipped: true } }),
  };
  from.mockReturnValue(query);
  const client = new QueryClient();
  const { result, rerender, unmount } = renderHook(useEquipPlayerEquipment, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await act(async () => {
    await result.current.equipGearAsync({ playerEquipmentId: "item", equip: true });
  });
  expect(from).toHaveBeenCalledWith("player_equipment_inventory");
  expect(query.eq).toHaveBeenCalledWith("profile_id", "artist-a");
  expect(query.update).toHaveBeenCalledWith({ is_equipped: true });
  active.profileId = "artist-b";
  rerender();
  query.maybeSingle.mockResolvedValueOnce({ data: { id: "item", is_equipped: false } });
  await act(async () => {
    await result.current.equipGearAsync({
      playerEquipmentId: "item",
      equip: false,
      inventorySource: "luthiery",
    });
  });
  expect(from).toHaveBeenLastCalledWith("player_equipment");
  expect(query.eq).toHaveBeenLastCalledWith("profile_id", "artist-b");
  expect(query.update).toHaveBeenLastCalledWith({ is_equipped: false, equipped: false });
  query.maybeSingle.mockResolvedValueOnce({ data: null });
  await expect(result.current.equipGearAsync({ playerEquipmentId: "other", equip: true })).rejects.toThrow(
    "Gear not found",
  );
  unmount();
  client.clear();
});
