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
      <PregnancyDashboard key={userId+":"+profileId} userId={userId} profileId={profileId} pets={management.pets}/> : null}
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
