import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { AdoptionRequest, OwnedPet } from "./petManagement";

// Deliberate release lock. No requests run until the schema, housing and
// welfare gates are certified and a subsequent release explicitly enables it.
export const PET_MANAGEMENT_ENABLED = false;
const db = supabase as unknown as SupabaseClient;

export function usePetManagement(userId:string|null,profileId:string|null) {
  const enabled=PET_MANAGEMENT_ENABLED && !!userId && !!profileId;
  const client=useQueryClient();
  const key=["animal-kingdom","owned-pets",userId,profileId] as const;
  const query=useQuery({
    queryKey:key,
    enabled,
    queryFn:async():Promise<OwnedPet[]>=>{
      if(!enabled || !profileId) throw new Error("Pet management is not enabled.");
      const {data,error}=await db.from("player_pets")
        .select("id,profile_id,breed_id,name,adopted_at").eq("profile_id",profileId).order("adopted_at");
      if(error) throw error;
      return (data??[]) as OwnedPet[];
    },
  });
  const adopt=useMutation({
    retry:false,
    mutationFn:async(request:AdoptionRequest)=>{
      if(!enabled || !profileId) throw new Error("Pet adoption is not enabled.");
      const {error}=await db.rpc("adopt_pet",{p_profile_id:profileId,p_breed_id:request.breedId,p_name:request.name,p_request_id:request.requestId});
      if(error) throw error;
    },
    onSuccess:()=>client.invalidateQueries({queryKey:key,exact:true}),
  });
  const rename=useMutation({
    retry:false,
    mutationFn:async({petId,name}:{petId:string;name:string})=>{
      if(!enabled || !profileId) throw new Error("Pet management is not enabled.");
      const {error}=await db.rpc("rename_pet",{p_profile_id:profileId,p_pet_id:petId,p_name:name});
      if(error) throw error;
    },
    onSuccess:()=>client.invalidateQueries({queryKey:key,exact:true}),
  });
  return {enabled,pets:enabled?query.data:undefined,loading:enabled&&query.isLoading,failed:enabled&&query.isError,
    refresh:query.refetch,adopt:adopt.mutateAsync,rename:rename.mutateAsync};
}
