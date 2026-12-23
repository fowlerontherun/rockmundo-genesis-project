import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SetlistArrangementPlanner } from "./SetlistArrangementPlanner";

vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "p" }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("./SetlistEquipmentManifest", () => ({ SetlistEquipmentManifest: () => null }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) =>
    queryKey[0] === "stagecraft-setlist-roster"
      ? { data: [{ id: "m", name: "Lee", profile_id: "p", instrument_role: "Electric Guitar",
          instrument_roles: ["Electric Guitar", "Keyboards"], vocal_role: "Lead Vocals" }] }
      : {},
}));

afterEach(() => { localStorage.clear(); });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("keeps the saved multi-role choice through a repeat click and distinguishes unsaved defaults", () => {
  render(<SetlistArrangementPlanner bandId="band" setlistId="set" originalSongIds={[]}
    items={[{ id: "first", songId: "song", title: "Debut", section: "main", position: 1 }]} />);
  click("Open song-by-song arrangement planner");
  click("Edit arrangement");
  click("Keyboards");
  click("Save occurrence on this device");
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  click("Live");
  expect(screen.getByRole("button", { name: "Keyboards" })).toHaveAttribute("aria-pressed", "true");
  click("Roster defaults");
  expect(screen.queryByText("Saved on this device.")).toBeNull();
  click("Close");
  click("Edit arrangement");
  expect(screen.getByRole("button", { name: "Keyboards" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Lead Vocals" })).toHaveAttribute("aria-pressed", "true");
});
