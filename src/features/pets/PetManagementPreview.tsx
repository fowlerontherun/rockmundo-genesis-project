import { PartnerSearch } from "./PartnerSearch";
import { InvitationItem, type Invitation, type ResponseAction } from "./InvitationItem";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { PregnancyProgress, type PregnancyStatus } from "./PregnancyProgress";
import type { OwnedPet } from "./petManagement";
import { usePetManagement } from "./usePetManagement";
import { PetManagementPanel } from "./PetManagementPanel";

export function PetManagementPreview({userId,profileId}:{userId:string|null;profileId:string|null}) {
  const management=usePetManagement(userId,profileId);
  return <>
    <PetManagementPanel key={userId+":"+profileId} {...management}/>
    {management.enabled && userId && profileId && !management.failed && management.pets?.length ?
      <> <PartnerSearch key={"search:"+userId+":"+profileId} userId={userId} profileId={profileId} pets={management.pets}/>
      <InvitationInbox key={"invites:"+userId+":"+profileId} userId={userId} profileId={profileId}/>
      <PregnancyDashboard key={userId+":"+profileId} userId={userId} profileId={profileId} pets={management.pets}/></> : null}
  </>;
}

function PregnancyDashboard({ userId, profileId, pets }: { userId: string; profileId: string; pets: OwnedPet[] }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["pet-pregnancies", userId, profileId],
    enabled: open,
    retry: false,
    refetchInterval: open ? 60000 : false,
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as SupabaseClient)
        .rpc("get_pet_pregnancy_status", { p_profile_id: profileId });
      if (error || !Array.isArray(data)) throw new Error("Status unavailable");
      return data as PregnancyStatus[];
    },
  });
  const names = new Map(pets.filter(p => p.profile_id === profileId && !p.memorialized_at).map(p => [p.id, p.name]));
  const rows = query.data?.filter(row => names.has(row.mother_id)) ?? [];
  return <details className="mt-3 rounded-xl border bg-card p-4 text-sm"
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Pregnancy and recovery</summary>
    {open && <div className="mt-3 space-y-3" aria-live="polite">
      {query.isError ? <p>Status unavailable. <button type="button" className="underline"
        onClick={() => void query.refetch()}>Try again</button></p>
        : query.isLoading ? <p>Checking your pets…</p>
        : rows.length ? <ul className="space-y-2">{rows.map(row =>
          <PregnancyProgress key={row.mother_id} name={names.get(row.mother_id)!} status={row}/>)}</ul>
        : <p>No current pregnancies or recoveries.</p>}
      <p className="text-xs text-muted-foreground">Breeding is currently disabled.</p>
    </div>}
  </details>;
}

function InvitationInbox({userId, profileId}: {userId: string; profileId: string}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const db = supabase as unknown as SupabaseClient;
  const query = useQuery({
    queryKey: ["pet-invitations", userId, profileId],
    enabled: open,
    retry: false,
    refetchInterval: open ? 60000 : false,
    queryFn: async () => {
      const {data, error} = await db.rpc("get_pet_invitations", {p_profile_id: profileId});
      if (error || !Array.isArray(data)) throw new Error("Inbox unavailable");
      return data as Invitation[];
    },
  });
  async function respond(id: string, action: ResponseAction) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const {data, error} = await db.rpc("respond_pet_invitation", {
        p_profile_id: profileId, p_invitation: id, p_action: action,
      });
      if (error) throw error;
      setMessage("Invitation " + data + ".");
    } catch {
      setMessage("Could not update this invitation. Check its current status.");
    } finally {
      await query.refetch();
      setBusy(false);
    }
  }
  return <details className="mt-3 rounded-xl border bg-card p-4 text-sm"
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Breeding invitations</summary>
    {open && <div className="mt-3 space-y-3">
      <p>Accepting gives consent. Pregnancy requires a separate step. You can withdraw consent before it starts.</p>
      <p role="status">{message}</p>
      {query.isError ? <button type="button" onClick={() => void query.refetch()}>Inbox unavailable. Try again</button>
        : query.isLoading ? <p>Checking invitations…</p>
        : query.data?.length ? <ul className="space-y-2">{query.data.map(item =>
          <InvitationItem key={item.invitation_id} item={item} busy={busy}
            respond={action => void respond(item.invitation_id, action)}/>)}</ul>
        : <p>No open invitations.</p>}
    </div>}
  </details>;
}
