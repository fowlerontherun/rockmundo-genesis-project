import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CollaboratorInviteDialog } from "./CollaboratorInviteDialog";
const { calls, invite, collaborators } = vi.hoisted(() => ({ calls: [] as { table: string; select: string; filters: Record<string, unknown> }[], invite: vi.fn(), collaborators: [] }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "character1" }) }));
vi.mock("@/hooks/useCollaborationInvites", () => ({ useCollaborationInvites: () => ({ collaborators, loadingCollaborators: false, inviteCollaborator: { mutateAsync: invite, isPending: false } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: "account1" } } }) },
  from: (table: string) => {
    const call = { table, select: "", filters: {} as Record<string, unknown> }; calls.push(call);
    const response = () => ({ error: null, data: table === "profiles" ? { id: "character1", cash: 1000 } : table === "friendships" ? [] : call.select === "band_id" ? [{ band_id: "band1" }, { band_id: "band2" }] : [{ profiles: { id: "writer1", username: "Guest Writer", avatar_url: null } }] });
    const q = { select: (value: string) => { call.select = value; return q; }, eq: (key: string, value: unknown) => { call.filters[key] = value; return q; }, neq: (key: string, value: unknown) => { call.filters[`not:${key}`] = value; return q; }, in: (key: string, value: unknown) => { call.filters[key] = value; return q; }, or: () => q, single: async () => response(), then: (resolve: (value: unknown) => unknown) => Promise.resolve(response()).then(resolve) };
    return q;
  },
} }));
afterEach(cleanup);
it("discovers co-writers across all active character bands and invites bandmates without fees", async () => {
  calls.length = 0; invite.mockResolvedValue({ id: "invite1" });
  render(<CollaboratorInviteDialog projectId="project1" open onOpenChange={() => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: /Guest Writer/ }));
  expect(screen.getByText(/As a band member, no compensation is required/)).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send Invitation" })); });
  await vi.waitFor(() => expect(invite).toHaveBeenCalledWith(expect.objectContaining({ projectId: "project1", inviteeProfileId: "writer1", isBandMember: true, compensationType: "none" })));
  const members = calls.find(call => call.table === "band_members" && call.select !== "band_id");
  expect(members?.select).toContain("profiles!band_members_profile_id_fkey");
  expect(members?.filters).toEqual({ band_id: ["band1", "band2"], member_status: "active", "not:profile_id": "character1" });
  expect(calls.some(call => call.table === "band_members" && call.filters.profile_id === "character1")).toBe(true);
});
