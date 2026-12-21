import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LiveGigs from "./LiveGigs";

const fixture = vi.hoisted(() => ({
  id: "712ade70-68ee-4c98-942d-35fed7039e53",
  profileId: "viewer" as string | null,
  v2: true,
  allowed: true,
  status: "scheduled",
  end: null as string | null,
  ready: null as string | null,
  lookups: vi.fn(),
}));

vi.mock("@/config/uiV2", () => ({
  get uiV2Class() { return fixture.v2 ? "rm-ui-v2" : undefined; },
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: fixture.profileId }) }));
vi.mock("@/components/gig/LiveWorkspaceHeader", () => ({ LiveWorkspaceHeader: () => null }));
vi.mock("@/components/gig/GigAudiencePolls", () => ({ GigAudiencePolls: () => null }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: (key: string, id: string) => {
          if (table !== "gigs") return Promise.resolve({ data: [] });
          if (key === "status") return { order: () => ({ limit: () => Promise.resolve({ data: [] }) }) };
          return {
            in: (column: string, statuses: string[]) => ({
              maybeSingle: async () => {
                fixture.lookups(id, column, statuses);
                return { data: fixture.allowed && id === fixture.id && statuses.includes(fixture.status)
                  ? { id, status: fixture.status, scheduled_date: "2026-12-21T13:45:00Z",
                      scheduled_end: fixture.end, result_ready_at: fixture.ready,
                      band: { id: "band", name: "Fixture band" }, venue: { name: "Fixture venue" } }
                  : null };
              },
            }),
          };
        },
      }),
    }),
  },
}));

function openLink() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[`/live-gigs?gig=${fixture.id}`]}><LiveGigs /></MemoryRouter>
  </QueryClientProvider>);
  return async (status: string, end: string | null = null, ready: string | null = null) => {
    Object.assign(fixture, { status, end, ready });
    await act(async () => { await client.invalidateQueries({ queryKey: ["shared-gig"] }); });
    expect(client.getQueryData(["shared-gig", fixture.profileId, fixture.id])).toMatchObject({ status });
  };
}

describe("shared live gig lifecycle", () => {
  beforeEach(() => {
    Object.assign(fixture, { profileId: "viewer", v2: true, allowed: true, status: "scheduled", end: null, ready: null });
    fixture.lookups.mockClear();
  });

  it("keeps the same V2 link visible through explicit processing until the result is ready", async () => {
    const transition = openLink();
    await screen.findByText("Fixture band · Fixture venue");
    const card = screen.getByText("Shared gig").parentElement!.parentElement!;
    expect(within(card).getByText("scheduled")).toBeVisible();
    await transition("in_progress", "2999-01-01T00:00:00Z");
    expect(await within(card).findByText("Live now")).toBeVisible();
    await transition("in_progress", "2000-01-01T00:00:00Z");
    expect(await within(card).findByText("processing outcome")).toBeVisible();
    for (const status of ["ready_for_completion", "processing_outcome", "completed"]) {
      await transition(status);
      expect(await within(card).findByText("processing outcome")).toBeVisible();
      expect(screen.queryByText("Join crowd")).not.toBeInTheDocument();
    }
    await transition("completed", null, "2026-12-21T15:00:00Z");
    expect(await within(card).findByText("completed")).toBeVisible();
    await transition("cancelled");
    expect(await within(card).findByText("cancelled")).toBeVisible();
  });

  it("keeps V1 shared-link behavior unchanged", async () => {
    Object.assign(fixture, { v2: false, status: "processing_outcome" });
    openLink();
    expect(await screen.findByText("Event unavailable.")).toBeVisible();
    expect(fixture.lookups).toHaveBeenCalledWith(fixture.id, "status", ["scheduled", "in_progress", "completed", "cancelled"]);
  });

  it("keeps a row denied by the data source unavailable", async () => {
    Object.assign(fixture, { allowed: false, status: "processing_outcome" });
    openLink();
    expect(await screen.findByText("Event unavailable.")).toBeVisible();
    expect(fixture.lookups).toHaveBeenCalledWith(fixture.id, "status", expect.arrayContaining(["processing_outcome"]));
  });

  it("does not run the shared lookup without a selected profile", async () => {
    fixture.profileId = null;
    openLink();
    expect(await screen.findByText("No gigs are live right now. Check back later.")).toBeVisible();
    expect(screen.getByText("Event unavailable.")).toBeVisible();
    expect(fixture.lookups).not.toHaveBeenCalled();
  });
});
