import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FestivalGuestSolo } from "./FestivalGuestSolo";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (value: string) => void; children: React.ReactNode }) => <select aria-label="Guest band member" value={value} onChange={e => onValueChange(e.target.value)}>{children}</select>,
  SelectTrigger: () => <option value="">Choose guest</option>, SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const initial = { bookingVersion: 4, editable: true, candidates: [{ id: "guest-1", name: "Fowler", band_name: "Friendly Band" }], invitations: [] };
const invitation = { id: "invite-1", version: 7, status: "pending", guestName: "Fowler", hostBand: "Host", guestBand: "Friendly Band", incoming: true, isGuest: true, joined: false, rewarded: false, shared: false, canJoin: false };
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><FestivalGuestSolo bookingId="booking-1" characterId="character-1" /></QueryClientProvider>);
  return client;
}
describe("festival guest actions", () => {
  it("invites the chosen character using the current booking version and no assumed sharing consent", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: initial, error: null }).mockResolvedValueOnce({ data: { ...initial, invitations: [{ ...invitation, incoming: false }] }, error: null });
    const client = mount();
    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "guest-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Invite guest" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenLastCalledWith("festival_guest_solo", expect.objectContaining({ p_action: "invite", p_expected_version: 4, p_guest_profile_id: "guest-1", p_share: false })));
    await waitFor(() => expect(client.getQueryData(["festival-guest-solo", "character-1", "booking-1"])).toMatchObject({ invitations: [{ id: "invite-1" }] }));
    client.clear();
  });
  it("accepts with the invitation version and explicit sharing consent", async () => {
    const data = { ...initial, invitations: [invitation] };
    mocks.rpc.mockResolvedValueOnce({ data, error: null }).mockResolvedValueOnce({ data: { ...data, invitations: [{ ...invitation, version: 8, status: "accepted" }] }, error: null });
    const client = mount();
    await screen.findByRole("button", { name: "Accept solo" });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Accept solo" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenLastCalledWith("festival_guest_solo", expect.objectContaining({ p_action: "accept", p_expected_version: 7, p_invitation_id: "invite-1", p_share: true })));
    await waitFor(() => expect(client.getQueryData(["festival-guest-solo", "character-1", "booking-1"])).toMatchObject({ invitations: [{ status: "accepted", version: 8 }] }));
    client.clear();
  });
  it("keeps the previous invitation when the server rejects a stale action", async () => {
    const data = { ...initial, invitations: [invitation] };
    mocks.rpc.mockResolvedValueOnce({ data, error: null }).mockResolvedValueOnce({ data: null, error: new Error("Invitation changed") });
    const client = mount();
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    await screen.findByRole("alert");
    expect(client.getQueryData(["festival-guest-solo", "character-1", "booking-1"])).toEqual(data);
    client.clear();
  });
  it("sends live joining through the protected server action without awarding client-side XP", async () => {
    const data = { ...initial, editable: false, invitations: [{ ...invitation, status: "accepted", canJoin: true }] };
    mocks.rpc.mockResolvedValueOnce({ data, error: null }).mockResolvedValueOnce({ data: { ...data, invitations: [{ ...data.invitations[0], joined: true, canJoin: false, version: 8 }] }, error: null });
    const client = mount();
    fireEvent.click(await screen.findByRole("button", { name: "Join on stage" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenLastCalledWith("festival_guest_solo", expect.objectContaining({ p_action: "join", p_expected_version: 7 })));
    await waitFor(() => expect(client.getQueryData(["festival-guest-solo", "character-1", "booking-1"])).toMatchObject({ invitations: [{ joined: true, rewarded: false }] }));
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    client.clear();
  });
});