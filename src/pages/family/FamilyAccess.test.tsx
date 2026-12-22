import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import ChildDetail from "./ChildDetail";
import FamilyTimeline from "./FamilyTimeline";

const state = vi.hoisted(() => ({
  children: [] as {id: string; name: string; surname: string}[], profileId: "parent", child: vi.fn(), requests: vi.fn(), filter: vi.fn(), generate: vi.fn(), interactions: vi.fn(),
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => state }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (table: string) => ({
    select() { return this; },
    eq() { return this; },
    in() { return this; },
    or(filter: string) {
      state.filter(filter);
      return table === "player_children" ? this : state.requests();
    },
    maybeSingle: state.child,
    order() { return this; },
    limit: state.interactions,
  }) },
}));
vi.mock("@/hooks/useChildPlanning", () => ({
  usePlayerChildren: () => ({ data: state.children }),
  useChildRequests: () => ({ data: [] }),
}));
vi.mock("@/hooks/useChildSchoolEvents", () => ({
  useChildSchoolEvents: () => ({ data: [] }),
  useChildrenSchoolEvents: () => ({ data: [] }),
  useGenerateSchoolMilestones: () => ({ mutate: state.generate }),
  useAutoGenerateMilestones: vi.fn(),
}));
vi.mock("@/hooks/useChildTraits", () => ({
  useResolvedChildTraits: () => [],
  useChildSynergiesForTraits: () => [],
}));
vi.mock("@/hooks/useChildAgeProgression", async importActual => ({
  ...await importActual<typeof import("@/hooks/useChildAgeProgression")>(),
  useChildAgeProgression: () => null,
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  state.profileId = "parent";
  state.children = [];
});
const child = { id: "kid", parent_a_id: "other", parent_b_id: "parent", name: "Jess", surname: "Jones", current_age: 0 };

function mount(path = "/family/child/kid") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <MemoryRouter initialEntries={[path]}>
    <QueryClientProvider client={client}>
      <Routes>
        <Route path="/family/child/:childId" element={<ChildDetail />} />
        <Route path="/family/timeline" element={<FamilyTimeline />} />
      </Routes>
    </QueryClientProvider>
  </MemoryRouter>;
  const view = render(tree());
  return () => view.rerender(tree());
}

it("waits for a matching parent and discards a stale response after character switch", async () => {
  state.child.mockResolvedValue({ data: child });
  state.interactions.mockResolvedValue({ data: [] });
  const refresh = mount();
  expect(screen.getByRole("status")).toBeTruthy();
  expect(state.generate).not.toHaveBeenCalled();
  expect(state.interactions).not.toHaveBeenCalled();
  await screen.findByRole("heading", { name: "Jess Jones" });
  expect(state.filter).toHaveBeenCalledWith("parent_a_id.eq.parent,parent_b_id.eq.parent");
  await waitFor(() => expect(state.generate).toHaveBeenCalledTimes(1));
  state.profileId = "unrelated";
  refresh();
  expect(screen.queryByText("Jess Jones")).toBeNull();
  await screen.findByText("Family details unavailable");
  expect(state.child).toHaveBeenCalledTimes(2);
  expect(state.generate).toHaveBeenCalledTimes(1);
  expect(state.interactions).toHaveBeenCalledTimes(1);
});

it("does not start history or milestone requests for a missing child", async () => {
  state.child.mockResolvedValue({ data: null });
  mount();
  await screen.findByText("Family details unavailable");
  expect(state.generate).not.toHaveBeenCalled();
  expect(state.interactions).not.toHaveBeenCalled();
});

it("retries a failed history request without presenting an empty timeline", async () => {
  state.requests.mockResolvedValueOnce({ error: new Error("offline") }).mockResolvedValue({ data: [] });
  mount("/family/timeline");
  await screen.findByRole("alert");
  expect(screen.queryByText("No events yet")).toBeNull();
  fireEvent.click(screen.getByText("Retry"));
  await screen.findByText("No events yet");
  expect(state.requests).toHaveBeenCalledTimes(2);
});

it("displays recorded care notes and hides them when switching characters", async () => {
  state.children = [child];
  state.requests.mockResolvedValue({ data: [] });
  state.interactions.mockResolvedValue({ data: [{
    id: "event", child_id: child.id, created_at: "2026-01-01T00:00:00Z",
    interaction_type: "play", notes: "Played piano together",
  }] });
  const refresh = mount("/family/timeline");
  await screen.findByText(/Played piano together/);
  state.children = [];
  state.profileId = "unrelated";
  refresh();
  expect(screen.queryByText(/Played piano together/)).toBeNull();
  await screen.findByText("No events yet");
});
