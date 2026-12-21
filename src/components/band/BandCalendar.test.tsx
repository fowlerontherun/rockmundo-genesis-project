import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { BandCalendar } from "./BandCalendar";
import type { BandFestivalAppearance } from "@/features/festivals/appearances/bandFestivalAppearances";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
it("limits the calendar to the selected band and respects unconfirmed festival times", () => {
  const client = new QueryClient();
  for (const kind of ["gig", "rehearsal", "tour", "release"])
    client.setQueryData(
      ["band-calendar", "profile", "band", kind],
      kind === "gig" ? { scheduled_date: "2032-05-01", venues: { name: "Main hall" } } : null,
    );
  const festival = {
    bandId: "band",
    festivalName: "Sound Camp",
    festivalDate: "2099-05-01",
    editionId: "edition",
    festivalCompanyId: "company",
    timeConfirmed: false,
    venueTimezone: "UTC",
  } as BandFestivalAppearance;
  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <BandCalendar
          bandId="band"
          profileId="profile"
          festivals={{
            isPending: false,
            isError: false,
            data: [{ ...festival, bandId: "other", festivalName: "Other show" }, festival],
          }}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  expect(screen.queryByText(/Other show/)).toBeNull();
  expect(screen.getByText(/Sound Camp.*Set time TBA/)).toBeTruthy();
  expect(screen.getByRole("link", { name: /Main hall/ }).getAttribute("href")).toBe("/gigs?tab=upcoming");
  view.unmount();
  client.clear();
});
