import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import CharacterOverview from "@/pages/CharacterOverview";

vi.mock("@/config/uiV2", () => ({ uiV2Class: "rm-ui-v2" }));
vi.mock("@/hooks/use-auth-context", () => ({ useAuth: () => ({ user: { id: "u" } }) }));
vi.mock("@/hooks/useGameCalendar", () => ({ useGameCalendar: () => ({ data: null }) }));
vi.mock("@/components/achievements/PinnedBadgesPanel", () => ({ PinnedBadgesPanel: () => null }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => active }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => game }));
vi.mock("@/hooks/useHousing", () => ({
  usePlayerProperties: () => ({ data: [] }),
  usePlayerRental: () => ({ data: null }),
}));
vi.mock("@/hooks/useSkinStore", () => ({ useOwnedSkins: () => ({ data: [] }) }));
vi.mock("@/hooks/useEquipmentStore", () => ({
  useCharacterEquipment: () => ({
    data: [
      {
        profile_id: "one",
        id: "gear",
        is_equipped: true,
        equipment: { name: "First guitar", category: "guitar" },
      },
    ],
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/band/PortraitLineup", () => ({ default: () => <p>Saved appearance</p> }));
const active = { profileId: "one" };
const game = {
  profile: { id: "one", display_name: "First artist", health: 0, level: 12 },
  xpWallet: { profile_id: "one", skill_xp_balance: 77 },
};
it("hides stale profile, XP, gear and preview during a character switch", async () => {
  const client = new QueryClient();
  for (const id of ["one", "two"])
    for (const label of [
      "active university courses",
      "children",
      "connections",
      "achievements",
      "personal instruments",
    ])
      client.setQueryData(["character-life", id, label], 0);
  const page = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/character"]}>
        <CharacterOverview />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(page());
  expect(screen.getByText("0%")).toBeTruthy();
  expect(screen.getByText("First guitar")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Wardrobe/ }).getAttribute("href")).toBe("/avatar-designer");
  expect(screen.getByText("77")).toBeTruthy();
  fireEvent.click(screen.getByText("Preview stage look"));
  await screen.findByText("Saved appearance");
  active.profileId = "two";
  view.rerender(page());
  expect(screen.queryByText("First artist")).toBeNull();
  game.profile = { ...game.profile, id: "two", display_name: "Second artist" };
  view.rerender(page());
  expect(screen.getByText("Second artist")).toBeTruthy();
  expect(screen.queryByText("77")).toBeNull();
  expect(screen.queryByText("First guitar")).toBeNull();
  expect(screen.queryByText("Saved appearance")).toBeNull();
  view.unmount();
  client.clear();
});
