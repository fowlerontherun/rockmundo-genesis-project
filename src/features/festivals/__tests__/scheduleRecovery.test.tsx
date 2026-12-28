import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { FestivalArtistScheduleFinaliser } from "../scheduling/components/FestivalArtistScheduleFinaliser";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, disabled, onValueChange }: {
    children: ReactNode; value: string; disabled: boolean; onValueChange: (value: string) => void;
  }) => <select value={value} disabled={disabled} onChange={e => onValueChange(e.target.value)}>
    <option value="">Choose</option>{children}</select>,
  SelectTrigger: () => null, SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => children,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}));

it("rejects a shortened slot after a refresh and saves an explicit zero DJ quality", async () => {
  const client = new QueryClient();
  const slot = { id: "first", stageName: "Main", startAt: "2030-06-01T12:00:00Z", endAt: "2030-06-01T13:00:00Z" };
  const queue = { editionId: "summer", slots: [slot], lineup: [], bookings: [
    { id: "band", bandName: "Test", supported: true, setMinutes: 60, currencyCode: "GBP", agreedFeeMinor: 1000 },
  ] };
  rpc.mockImplementation(async name => ({ data: name === "get_festival_artist_booking_schedule_queue"
    ? queue : { stageSlotId: "first", isNpcDj: true } }));
  const page = render(<QueryClientProvider client={client}><FestivalArtistScheduleFinaliser editionId="summer" /></QueryClientProvider>);
  const button = await screen.findByRole("button", { name: "Confirm slot" });
  const [band, dj] = screen.getAllByRole("combobox");
  fireEvent.change(band, { target: { value: "first" } });
  expect(button).toBeEnabled();
  client.setQueryData(["festivals", "artist-schedule-queue", "summer"], {
    ...queue, slots: [{ ...slot, endAt: "2030-06-01T12:59:59Z" }],
  });
  await waitFor(() => expect(button).toBeDisabled());
  fireEvent.change(dj, { target: { value: "first" } });
  const quality = screen.getByLabelText("DJ quality");
  const add = screen.getByRole("button", { name: "Add DJ" });
  fireEvent.change(quality, { target: { value: "1.5" } });
  expect(add).toBeDisabled();
  fireEvent.change(quality, { target: { value: "0" } });
  fireEvent.click(add);
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("set_festival_stage_slot_npc_dj",
    expect.objectContaining({ p_quality: 0, p_stage_slot_id: "first" })));
  page.unmount();
  client.clear();
});
