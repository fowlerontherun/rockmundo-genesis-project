import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import Detail from "@/pages/bands/[bandId]/governance/detail";
import New from "@/pages/bands/[bandId]/governance/new";
import Dashboard from "@/pages/bands/[bandId]/governance/index";

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  rows: {} as Record<string, unknown>,
  active: "p",
}));
vi.mock("@/hooks/useActiveProfile", () => ({
  useActiveProfile: () => ({ profileId: "p", userId: "u" }),
}));
vi.mock("@/services/profileService", () => ({
  getActiveProfile: async () => ({ id: mock.active }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: mock.rpc,
    from: (table: string) => {
      const result = { data: mock.rows[table], error: null };
      return {
        ...result,
        select(fields: string) {
          mock.select(table, fields);
          return this;
        },
        eq(k: string, v: string) {
          mock.eq(table, k, v);
          return this;
        },
        limit: () => result,
        order: () => result,
        maybeSingle: () => result,
      };
    },
  },
}));
const decision = {
  id: "one",
  band_id: "band",
  status: "open",
  title: "Play the festival",
  description: "Slot B",
  proposal_type: "accept_gig",
  voting_method: "simple_majority",
  votes_visibility: "hidden_until_close",
  votes_changeable: false,
  closes_at: "2099-04-04T00:00:00Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.active = "p";
  mock.rpc.mockResolvedValue({ data: "one", error: null });
  mock.rows = {
    band_members: { role: "leader", member_status: "active" },
    band_proposals: decision,
    profiles: [{ id: "p" }],
    band_proposal_eligible_voters: { profile_id: "p" },
    band_proposal_type_policies: [
      {
        proposal_type: "accept_gig",
        voting_method: "simple_majority",
        approval_threshold: 0.5,
      },
    ],
  };
});
afterEach(cleanup);
function mount(path = "/proposals/one") {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={["/bands/band/governance" + path]}>
        <Routes>
          <Route
            path="/bands/:bandId/governance/proposals/new"
            element={<New />}
          />
          <Route
            path="/bands/:bandId/governance/proposals/:proposalId"
            element={<Detail />}
          />
          <Route
            path="/bands/:bandId/governance"
            element={path === "" ? <Dashboard /> : <p>Saved</p>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
it("keeps draft links out of another character's dashboard", async () => {
  mock.rows.band_members = { role: "member" };
  mock.rows.band_proposals = [
    decision,
    {
      ...decision,
      id: "two",
      title: "Private",
      status: "draft",
      created_by: "other",
    },
  ];
  mount("");
  expect(
    await screen.findByRole("link", { name: "Review Play the festival" }),
  ).toHaveAttribute("href", "/bands/band/governance/proposals/one");
  expect(screen.queryByText("Private")).toBeNull();
  expect(screen.queryByText("Create proposal")).toBeNull();
});
it("loads the scoped decision without reading hidden totals and confirms before sending", async () => {
  mount();
  await screen.findByText("Slot B");
  expect(mock.eq).toHaveBeenCalledWith("band_proposals", "band_id", "band");
  expect(mock.eq).toHaveBeenCalledWith(
    "band_proposal_eligible_voters",
    "profile_id",
    "p",
  );
  expect(mock.select).not.toHaveBeenCalledWith(
    "band_proposals",
    "result_snapshot",
  );
  fireEvent.click(screen.getByText("yes"));
  expect(mock.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Confirm yes"));
  await screen.findByText("Vote recorded");
  expect(mock.rpc).toHaveBeenCalledWith("cast_band_proposal_vote", {
    target_proposal_id: "one",
    vote_choice: "yes",
  });
});
it.each(["wrong band", "closed", "expired", "ineligible", "locked"])(
  "blocks voting when %s",
  async (reason) => {
    if (reason === "wrong band")
      mock.rows.band_proposals = { ...decision, band_id: "other" };
    if (reason === "closed")
      mock.rows.band_proposals = { ...decision, status: "passed" };
    if (reason === "expired")
      mock.rows.band_proposals = { ...decision, closes_at: "2001-01-01" };
    if (reason === "ineligible") mock.rows.band_proposal_eligible_voters = null;
    if (reason === "locked") mock.rows.band_proposal_votes = { choice: "no" };
    mount();
    await screen.findByText(
      reason === "wrong band" ? /Proposal unavailable/ : "Slot B",
    );
    expect(screen.queryByText("yes")).toBeNull();
    expect(mock.rpc).not.toHaveBeenCalled();
  },
);
it.each(["changed", "ambiguous"])(
  "stops a submission if identity is %s",
  async (reason) => {
    mount();
    fireEvent.click(await screen.findByText("no"));
    if (reason === "changed") mock.active = "other";
    else mock.rows.profiles = [{ id: "other" }, { id: "p" }];
    fireEvent.click(screen.getByText("Confirm no"));
    await screen.findByRole("alert");
    expect(mock.rpc).not.toHaveBeenCalled();
  },
);
it("validates payload shape and opens only after preview", async () => {
  mount("/proposals/new");
  fireEvent.change(await screen.findByLabelText("Title"), {
    target: { value: "Our gig" },
  });
  const payload = screen.getByLabelText(/Action payload JSON/);
  fireEvent.change(payload, { target: { value: "[]" } });
  fireEvent.click(screen.getByText("Preview"));
  await screen.findByText(/valid JSON object/);
  fireEvent.change(payload, { target: { value: '{"gig_id":"stage"}' } });
  fireEvent.click(screen.getByText("Preview"));
  expect(mock.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Open vote"));
  await waitFor(() =>
    expect(mock.rpc).toHaveBeenCalledWith("create_band_proposal", {
      proposal_input: expect.objectContaining({
        status: "open",
        action_payload: { gig_id: "stage" },
      }),
    }),
  );
});
