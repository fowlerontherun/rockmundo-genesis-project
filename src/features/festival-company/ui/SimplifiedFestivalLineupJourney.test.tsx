import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FestivalArtistProgrammeResult } from "../domain/festivalArtistProgramme";
import { SimplifiedFestivalLineupManager } from "./SimplifiedFestivalLineupManager";

const { create, send, error } = vi.hoisted(() => ({
  create: vi.fn().mockResolvedValue({ offer: { id: "draft", offer_version: 4 } }),
  send: vi.fn().mockResolvedValue({}),
  error: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error, success: vi.fn() } }));
vi.mock("../application/useFestivalArtistWorkflows", () => ({
  useFestivalArtistCandidates: () => ({ data: { items: [] } }),
  useFestivalArtistAction: () => ({}),
  useFestivalEditionArtistAction: (action: string) => ({ mutateAsync: action === "createOffer" ? create : send }),
}));

describe("interested Festival artist", () => {
  it("shows the promised billing, validates the fee and respects the edition and deadline", async () => {
    const client = new QueryClient();
    const view = (edition: string, expiresAt: string | null = null) => {
      const data = {
        festivalDates: ["2035-04-05"], canWrite: true, applications: [], bookings: [], offers: [],
        invitations: [{ id: "artist", identity: { type: "npc", npcArtistId: "npc1" },
          message: "Proposed billing: headliner.", status: "interested", suggestedFeeMinor: 2500,
          suggestedDates: [], expiresAt }],
      } as unknown as FestivalArtistProgrammeResult;
      return <QueryClientProvider client={client}>
        <SimplifiedFestivalLineupManager festivalCompanyId="company" festivalEditionId={edition} data={data} />
      </QueryClientProvider>;
    };
    const page = render(view("first"));
    expect(screen.getByLabelText("Billing position")).toHaveTextContent(/headliner/i);
    const amount = () => screen.getByLabelText(/Final offer amount/);
    const submit = () => fireEvent.click(screen.getByRole("button", { name: "Send offer" }));
    fireEvent.change(amount(), { target: { value: "10.123" } });
    submit();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/two decimal/));
    expect(create).not.toHaveBeenCalled();
    page.rerender(view("second"));
    expect(amount()).toHaveValue(25);
    fireEvent.change(amount(), { target: { value: "31.42" } });
    submit();
    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ expectedVersion: 4 })));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      festivalEditionId: "second", feeMinor: 3142, billingPosition: "headliner",
    }));
    page.rerender(view("second", "2020-01-01T00:00:00Z"));
    expect(screen.queryByRole("button", { name: "Send offer" })).toBeNull();
    client.clear();
  });
});
