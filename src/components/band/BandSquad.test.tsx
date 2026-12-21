import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { BandSquad, type SquadMember } from "./BandSquad";
import { BandHighlights } from "./BandHighlights";
import { restoredBand, rememberBand } from "./bandSelection";
vi.mock("@/components/bands/BandMemberDetailDialog", () => ({
  BandMemberDetailDialog: ({ member }: { member: SquadMember }) => (
    <div role="dialog">{member.profile_id}</div>
  ),
}));
const artist: SquadMember = {
  id: "1",
  band_id: "band",
  profile_id: "artist",
  user_id: "user",
  profiles: {
    username: "singer",
    display_name: "Lead",
    avatar_url: "/photo.png",
    user_id: "user",
    level: 20,
  },
  role: "leader",
  instrument_role: "Guitar",
  instrument_roles: ["Guitar"],
  vocal_role: "Vocals",
  skill_contribution: 0,
  chemistry_contribution: 2,
  member_status: "active",
  travels_with_band: true,
  touring_member_cost: null,
};
const npc: SquadMember = {
  ...artist,
  id: "2",
  user_id: null,
  profile_id: null,
  profiles: null,
  role: "member",
  instrument_role: "Drums",
  instrument_roles: [],
  is_touring_member: true,
  touring_member_cost: 100,
  vocal_role: null,
};
const retry = vi.fn();
function squad(members: SquadMember[] | null, canRecruit = false, loading = false) {
  return (
    <MemoryRouter>
      <BandSquad
        bandId="band"
        profileId="artist"
        members={members}
        canRecruit={canRecruit}
        loading={loading}
        retry={retry}
      />
    </MemoryRouter>
  );
}
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
it("selects a character and touring player without offering a human schedule for an NPC", () => {
  render(squad([npc, artist]));
  const detail = within(screen.getByRole("region", { name: "Selected musician" }));
  expect(detail.getByText("0")).toBeTruthy();
  fireEvent.click(detail.getByRole("button", { name: /schedule/ }));
  expect(screen.getByRole("dialog").textContent).toBe("artist");
  fireEvent.click(screen.getByRole("button", { name: /Drums player/ }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(detail.getByText(/100 per week/)).toBeTruthy();
  expect(detail.queryByRole("button")).toBeNull();
  expect(screen.queryByText("Recruit")).toBeNull();
});
it("separates loading, errors, empty rosters and current-band recruitment", () => {
  const view = render(squad(null, false, true));
  expect(screen.getByRole("status")).toBeTruthy();
  view.rerender(squad(null));
  fireEvent.click(screen.getByText("Retry"));
  expect(retry).toHaveBeenCalledOnce();
  view.rerender(squad([{ ...artist, band_id: "other" }], true));
  expect(screen.getByText(/No members/)).toBeTruthy();
  expect(screen.getByText("Recruit").getAttribute("href")).toBe("/bands/band/recruitment");
});
it("only restores a selection for the same character while still a member", () => {
  rememberBand("artist", "second");
  const rows = [{ band_id: "first" }, { band_id: "second" }];
  expect(restoredBand("artist", rows, "first")).toBe("second");
  expect(restoredBand("other", rows, "first")).toBe("first");
  expect(restoredBand("artist", rows.slice(0, 1), "first")).toBe("first");
});
it("renders a solo artist with zero fans and no invented morale", () => {
  render(
    <MemoryRouter>
      <BandHighlights
        title="Solo"
        band={{
          total_fans: 0,
          performance_count: 1,
          chemistry_level: 42,
          morale: null,
          is_solo_artist: true,
          fame: 6,
          band_balance: -40,
          primary_genre: "Folk",
          genre: null,
          logo_url: null,
          status: "active",
        }}
      >
        {null}
      </BandHighlights>
    </MemoryRouter>,
  );
  expect(screen.getByText(/Solo artist/)).toBeTruthy();
  expect(screen.getByText("0")).toBeTruthy();
  expect(screen.getByText("—")).toBeTruthy();
});
