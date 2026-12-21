import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { DashboardToday } from "./DashboardToday";

vi.mock("./useBriefing", () => ({ useBriefing: () => ({ data: {} }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

it("uses the active character's membership IDs and features the band with the next gig", () => {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  const ids = ["a", "b"];
  const key = ["player", ids];
  client.setQueryData(["dashboard-today", "bands", ...key], [
    {id:"a", name:"First band"}, {id:"b", name:"Tour band"},
  ]);
  client.setQueryData(["dashboard-today", "gigs", ...key], [
    {band_id:"b", scheduled_date:"2030-01-01", venues:{name:"Hall", capacity:null}, tickets_sold:55},
  ]);
  client.setQueryData(["dashboard-today", "sessions", ...key], []);
  for (const panel of ["skills","contacts"]) client.setQueryData(["dashboard-today",panel,"player"], []);
  const view = render(<QueryClientProvider client={client}><MemoryRouter>
    <DashboardToday userId="user" profileId="player" artist={{name:"Artist"}} objectives={null}
      memberships={{data:ids, isPending:false, isError:false}} />
  </MemoryRouter></QueryClientProvider>);
  expect(screen.getByText("Tour band")).toBeTruthy();
  expect(screen.getByText("Hall")).toBeTruthy();
  expect(screen.queryByRole("progressbar")).toBeNull();
  view.unmount();
  client.clear();
});
