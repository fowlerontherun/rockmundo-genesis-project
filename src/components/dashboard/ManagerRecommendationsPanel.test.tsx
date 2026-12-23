import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ManagerRecommendationsPanel } from "./ManagerRecommendationsPanel";

const fixture = vi.hoisted(() => ({
  songs: [
    { id: "song-a", user_id: "account", profile_id: "character-a", status: "completed", archived: false },
    { id: "song-b", user_id: "account", profile_id: "character-b", status: "recorded", archived: false },
    { id: "archived-b", user_id: "account", profile_id: "character-b", status: "completed", archived: true },
  ],
  activities: [
    { id: "cancelled-a", profile_id: "character-a", title: "Cancelled rehearsal", status: "cancelled", scheduled_start: new Date(Date.now() + 86400000).toISOString() },
  ],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      type Row = Record<string, unknown>;
      let rows: Row[] = table === "songs" ? [...fixture.songs] : table === "player_scheduled_activities" ? [...fixture.activities] : [];
      let head = false;
      let count = false;
      const builder = {
        select: (_columns: string, options?: { head?: boolean; count?: string }) => {
          head = options?.head === true;
          count = options?.count === "exact";
          return builder;
        },
        eq: (key: string, value: unknown) => { rows = rows.filter(row => row[key] === value); return builder; },
        in: (key: string, values: unknown[]) => { rows = rows.filter(row => values.includes(row[key])); return builder; },
        or: (filter: string) => {
          if (filter === "archived.is.null,archived.eq.false") rows = rows.filter(row => row.archived !== true);
          return builder;
        },
        gte: (key: string, value: string) => { rows = rows.filter(row => String(row[key]) >= value); return builder; },
        lte: (key: string, value: string) => { rows = rows.filter(row => String(row[key]) <= value); return builder; },
        order: () => builder,
        limit: () => builder,
        then: (resolve: (result: unknown) => unknown) => Promise.resolve({ data: head ? null : rows, count: count ? rows.length : null, error: null }).then(resolve),
      };
      return builder;
    },
  },
}));

describe("manager recommendations active character", () => {
  it("does not mix another character's songs or a cancelled booking into recommendations", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const panel = (profileId: string) => <QueryClientProvider client={client}><MemoryRouter>
      <ManagerRecommendationsPanel userId="account" profile={{ id: profileId, health: 100, energy: 100 }} />
    </MemoryRouter></QueryClientProvider>;
    const view = render(panel("character-a"));
    expect(await screen.findByText("Record completed songs")).toBeInTheDocument();
    expect(screen.getByText("Book your next activity")).toBeInTheDocument();
    expect(screen.queryByText("Release finished recordings")).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelled rehearsal", { exact: false })).not.toBeInTheDocument();

    view.rerender(panel("character-b"));
    expect(await screen.findByText("Release finished recordings")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Record completed songs")).not.toBeInTheDocument());
    expect(screen.queryByText("Write your first song")).not.toBeInTheDocument();
    view.unmount();
    client.clear();
  });
});
