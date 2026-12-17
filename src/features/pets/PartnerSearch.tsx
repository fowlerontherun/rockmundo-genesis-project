import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { OwnedPet } from "./petManagement";
import { PartnerList, type Partner } from "./PartnerList";

type Options = { available: boolean; listed: boolean; matches: Partner[] };
const db = supabase as unknown as SupabaseClient;

export function PartnerSearch({userId, profileId, pets}: {userId:string; profileId:string; pets:OwnedPet[]}) {
  const [open,setOpen] = useState(false);
  const [selection,select] = useState("");
  const choices = pets.filter(p => p.profile_id===profileId && !p.memorialized_at &&
    (p.breed_id==="hamster:syrian" || (p.breed_id.startsWith("dog:") && p.breed_id!=="dog:mixed")));
  const pet = choices.find(p=>p.id===selection) ?? choices[0];
  if (!pet) return null;
  return <details className="mt-3 rounded-xl border bg-card p-4 text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Find a breeding partner</summary>
    {open && <>
      <label className="my-3 block">Your pet
        <select className="mt-1 block w-full rounded-md border bg-background p-2" value={pet.id} onChange={e=>select(e.target.value)}>
          {choices.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <Matches key={pet.id} userId={userId} profileId={profileId} petId={pet.id}/>
    </>}
  </details>;
}

function Matches({userId,profileId,petId}:{userId:string;profileId:string;petId:string}) {
  const cache=useQueryClient();
  const [after,page]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [requests] = useState(() => new Map<string,string>());
  const [message,notify]=useState("");
  const args={p_profile:profileId,p_pet:petId};
  const query=useQuery({
    queryKey:["pet-partners",userId,profileId,petId,after], retry:false,
    queryFn:async()=>{
      const {data,error}=await db.rpc("pet_partner_options",{...args,p_after:after});
      if(error || !Array.isArray(data?.matches)) throw new Error("Search unavailable");
      return data as Options;
    }
  });
  const options=query.data;
  async function update(partner?:string) {
    if(!options || busy) return;
    if(!partner && options.listed && !window.confirm("Stop listing this pet and withdraw all open invitations? Existing pregnancies will continue.")) return;
    setBusy(true);
    notify("");
    try {
      if(partner && !requests.has(partner)) requests.set(partner,crypto.randomUUID());
      const {error}=partner ? await db.rpc("send_pet_invitation",{...args,p_partner:partner,p_request:requests.get(partner)})
        : await db.rpc("set_pet_listing",{...args,p_enabled:!options.listed});
      if(error) throw error;
      if(partner) requests.delete(partner);
      notify(partner ? "Invitation sent. Check Breeding invitations for replies." : options.listed ? "Listing removed." : "Pet listed.");
      if(!partner) page(null);
    } catch {
      notify("Could not update. Check for an existing invitation or a daily limit.");
    } finally {
      await Promise.all(["pet-partners","pet-invitations"].map(key=>cache.invalidateQueries({queryKey:[key,userId,profileId]})));
      setBusy(false);
    }
  }
  if(query.isError) return <button type="button" onClick={()=>void query.refetch()}>Search unavailable. Try again</button>;
  if(!options) return <p>Checking availability…</p>;
  return <div className="space-y-3">
    <p role="status">{message}</p>
    {!options.available ? <p>Breeding invitations are paused for this pet.</p> :
      <p>Listing shares your pet’s name and breed with compatible owners. Invitations expire after 72 hours. Both owners must agree before breeding.</p>}
    {(options.available || options.listed) && <button type="button" className="min-h-11 rounded-md border px-3"
      disabled={busy} onClick={()=>void update()}>{options.listed ? "Remove listing" : "List my pet"}</button>}
    {options.available && options.listed && <>
      <PartnerList matches={options.matches} busy={busy} send={id=>void update(id)}/>
      {after && <button type="button" disabled={busy} onClick={()=>page(null)}>First page</button>}
      {options.matches.length>20 && <button type="button" className="ml-4" disabled={busy}
        onClick={()=>page(options.matches[19].id)}>More matches</button>}
    </>}
  </div>;
}
