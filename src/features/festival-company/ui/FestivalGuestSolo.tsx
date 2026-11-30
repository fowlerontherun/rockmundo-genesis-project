import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Guitar, UserPlus } from "lucide-react";

export const guestSoloSchema = z.object({
  bookingVersion: z.number(), editable: z.boolean(),
  candidates: z.array(z.object({ id: z.string(), name: z.string(), band_name: z.string() })),
  invitations: z.array(z.object({
    id: z.string(), version: z.number(), status: z.enum(["pending", "accepted", "declined", "withdrawn", "completed"]),
    guestName: z.string(), hostBand: z.string(), guestBand: z.string(), incoming: z.boolean(),
    isGuest: z.boolean(), joined: z.boolean(), rewarded: z.boolean(), shared: z.boolean(), canJoin: z.boolean(),
  })),
});
type Invitation = z.infer<typeof guestSoloSchema>["invitations"][number];
type Action = "invite" | "accept" | "decline" | "withdraw" | "join";

export function FestivalGuestSolo({ bookingId, characterId }: { bookingId: string; characterId: string }) {
  const client = useQueryClient();
  const key = ["festival-guest-solo", characterId, bookingId];
  const [guest, setGuest] = useState("");
  const [share, setShare] = useState(false);
  const query = useQuery({ queryKey: key, retry: false, refetchInterval: 30_000, queryFn: async () => {
    const { data, error } = await supabase.rpc("festival_guest_solo", { p_booking_id: bookingId });
    if (error) throw error;
    return guestSoloSchema.parse(data);
  } });
  const action = useMutation({ mutationFn: async ({ type, invitation }: { type: Action; invitation?: Invitation }) => {
    if (!query.data) throw new Error("Refresh guest invitations first");
    const { data, error } = await supabase.rpc("festival_guest_solo", {
      p_booking_id: bookingId, p_action: type, p_invitation_id: invitation?.id,
      p_expected_version: invitation?.version ?? query.data.bookingVersion,
      p_guest_profile_id: type === "invite" ? guest : undefined, p_share: share,
    });
    if (error) throw error;
    return guestSoloSchema.parse(data);
  }, onSuccess: data => {
    client.setQueryData(key, data); setGuest("");
    void client.invalidateQueries({ queryKey: ["festival-artist-opportunities"] });
  } });
  const outgoing = query.data?.invitations.find(i => !i.incoming && ["pending", "accepted", "completed"].includes(i.status));
  return <section className="space-y-2 border-t pt-3" aria-label="Guest solo">
    <h3 className="flex items-center gap-2 font-semibold"><Guitar className="h-4 w-4" />Guest solo</h3>
    <p className="text-xs text-muted-foreground">Bring a friendly band member on stage for a solo.</p>
    {query.isPending && <p role="status" className="text-xs">Loading guest invitations…</p>}
    {query.isError && <div role="alert" className="text-xs text-destructive">Guest invitations could not be loaded.<Button size="sm" variant="outline" onClick={() => void query.refetch()}>Retry</Button></div>}
    {query.data && !query.isError && <>
      <p className="text-xs text-muted-foreground">100 XP each for the guest and inviter after a verified completed show, once per character per edition. Unplayed solos earn no XP.</p>
      <label className="flex items-start gap-2 text-xs"><Checkbox checked={share} onCheckedChange={value => setShare(value === true)} disabled={action.isPending} /><span>Share the completed solo on our band’s Twaater, if both players agree.</span></label>
      {query.data.editable && !outgoing && <div className="flex flex-wrap gap-2">
        <Select value={guest} onValueChange={setGuest} disabled={action.isPending || query.data.candidates.length === 0}><SelectTrigger className="min-w-0 flex-1" aria-label="Guest band member"><SelectValue placeholder="Choose a friendly band member" /></SelectTrigger><SelectContent>{query.data.candidates.map(c => <SelectItem key={c.id} value={c.id}>{c.name} · {c.band_name}</SelectItem>)}</SelectContent></Select>
        <Button size="sm" disabled={!guest || action.isPending} onClick={() => action.mutate({ type: "invite" })}><UserPlus className="mr-1 h-4 w-4" />Invite guest</Button>
      </div>}
      {query.data.editable && !outgoing && query.data.candidates.length === 0 && <p className="text-xs text-muted-foreground">No eligible guests. Both bands need a confirmed booking here and an accepted touring friendship.</p>}
      {!query.data.editable && <p className="text-xs text-muted-foreground">Preparation invitations are closed for this edition.</p>}
      <ul className="space-y-2">{query.data.invitations.map(i => <li key={i.id} className="border-b py-2 text-xs">
        <p className="break-words font-medium">{i.guestName} · {i.guestBand} → {i.hostBand}</p>
        <p className="capitalize text-muted-foreground">{i.status}{i.joined && i.status !== "completed" ? " · joined on stage" : ""}{i.rewarded ? " · XP processed" : ""}{i.shared ? " · posted on Twaater" : ""}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {i.isGuest && i.status === "pending" && query.data.editable && <><Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ type: "accept", invitation: i })}>Accept solo</Button><Button size="sm" variant="outline" disabled={action.isPending} onClick={() => action.mutate({ type: "decline", invitation: i })}>Decline</Button></>}
          {i.canJoin && <Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ type: "join", invitation: i })}>Join on stage</Button>}
          {i.isGuest && i.status === "accepted" && !i.joined && !i.canJoin && <span className="text-muted-foreground">Waiting for the linked live show.</span>}
          {(i.isGuest || !i.incoming) && ["pending", "accepted"].includes(i.status) && !i.joined && <Button size="sm" variant="outline" disabled={action.isPending} onClick={() => action.mutate({ type: "withdraw", invitation: i })}>Withdraw</Button>}
        </div>
      </li>)}</ul>
    </>}
    {action.isError && <p role="alert" className="text-xs text-destructive">{action.error instanceof Error ? action.error.message : "The invitation could not be updated. Refresh and try again."}</p>}
    {action.isSuccess && <p role="status" className="text-xs">Guest invitation updated.</p>}
  </section>;
}