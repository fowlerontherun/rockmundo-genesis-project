import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { parsePetAppearance,type PetAppearance } from "./petAppearance";
import { parsePetEnrichment,type PetEnrichment } from "./petEnrichment";
import { parsePetPersonality,type PetPersonality } from "./petPersonality";
import { parseCompanionBenefitStatus,type CompanionBenefitStatus } from "./companionBenefits";
import { parseCareSkillStatus,type CareSkillStatus } from "./careSkillStatus";
import { parsePetWelfare, parsePetHealth, parsePetLifeStage, type PetLifeStage, type PetHealth, type AdoptionRequest, type OwnedPet, type PetCareStatus, type PetCareAction, type PetWelfare } from "./petManagement";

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
    refetchInterval:enabled?60_000:false,
    queryFn:async():Promise<{pets:OwnedPet[];companionBenefit?:CompanionBenefitStatus;careSkillStatus?:CareSkillStatus}>=>{
      if(!enabled || !profileId) throw new Error("Pet management is not enabled.");
      const {data,error}=await db.from("player_pets")
        .select("id,profile_id,breed_id,name,adopted_at,memorialized_at,memorial_age_game_days").eq("profile_id",profileId).order("adopted_at");
      if(error) throw error;
      const {data:care,error:careError}=await db.rpc("get_pet_care_status",{p_profile_id:profileId});
      if(careError) throw careError;
      const states=new Map<string,PetCareStatus>();
      for(const row of (care??[]) as {pet_id:string;care_status:string}[]){
        if(row.care_status==="approved_home" || row.care_status==="temporary_care_required" || row.care_status==="temporary_boarding" || row.care_status==="return_home_available") states.set(row.pet_id,row.care_status);
      }
      // Do not hide owned pets if welfare retrieval fails; missing scores
      // disable care actions until a successful refresh.
      const {data:welfare,error:welfareError}=await db.rpc("get_pet_welfare",{p_profile_id:profileId});
      const scores=new Map<string,PetWelfare>();
      if(!welfareError && Array.isArray(welfare)){
        for(const row of welfare){
          const parsed=parsePetWelfare(row);
          if(parsed && typeof row.pet_id==="string") scores.set(row.pet_id,parsed);
        }
      }
      const {data:health,error:healthError}=await db.rpc("get_pet_health",{p_profile_id:profileId});
      const healthScores=new Map<string,PetHealth>();
      if(!healthError && Array.isArray(health)){
        for(const row of health){
          const parsed=parsePetHealth(row);
          if(parsed && typeof row.pet_id==="string") healthScores.set(row.pet_id,parsed);
        }
      }
      const {data:life,error:lifeError}=await db.rpc("get_pet_life_stage",{p_profile_id:profileId});
      const stages=new Map<string,PetLifeStage>();
      if(!lifeError && Array.isArray(life)){
        for(const row of life){
          const parsed=parsePetLifeStage(row);
          if(parsed && typeof row.pet_id==="string") stages.set(row.pet_id,parsed);
        }
      }
      const pets=(data??[]) as OwnedPet[];
      const breeds=new Map(pets.map(p=>[p.id,p.breed_id]));
      const appearances=new Map<string,PetAppearance>();
      if(pets.length){
        const {data:rows,error:appearanceError}=await db.from("pet_appearances").select("pet_id,variant_id,artwork_version").in("pet_id",pets.map(p=>p.id));
        if(!appearanceError&&Array.isArray(rows)){
          for(const row of rows){
            if(typeof row.pet_id!=="string"||!breeds.has(row.pet_id))continue;
            const parsed=parsePetAppearance(breeds.get(row.pet_id)!,row);
            if(parsed)appearances.set(row.pet_id,parsed);
          }
        }
      }
      const personalities=new Map<string,PetPersonality>();
      const pilotIds=pets.filter(p=>p.breed_id==="hamster:syrian").map(p=>p.id);
      if(pilotIds.length){
        const {data:rows,error:personalityError}=await db.from("pet_personalities").select("pet_id,trait,assignment_version").in("pet_id",pilotIds);
        if(!personalityError&&Array.isArray(rows)){
          for(const row of rows){
            if(typeof row?.pet_id!=="string"||breeds.get(row.pet_id)!=="hamster:syrian")continue;
            const parsed=parsePetPersonality("hamster:syrian",row);
            if(parsed)personalities.set(row.pet_id,parsed);
          }
        }
      }
      const training=new Map<string,PetEnrichment>();
      if(pets.some(p=>p.breed_id==="hamster:syrian"&&!p.memorialized_at)){
        const {data:rows,error:trainingError}=await db.rpc("get_pet_enrichment_status",{p_profile_id:profileId});
        if(!trainingError&&Array.isArray(rows)){
          for(const row of rows){
            if(typeof row?.pet_id!=="string"||breeds.get(row.pet_id)!=="hamster:syrian")continue;
            const parsed=parsePetEnrichment(row);
            if(parsed)training.set(row.pet_id,parsed);
          }
        }
      }
      const {data:benefit,error:benefitError}=await db.rpc("get_pet_companion_benefit_status",{p_profile_id:profileId});
      const {data:skills,error:skillError}=await db.rpc("get_pet_care_skill_status",{p_profile_id:profileId});
      return {careSkillStatus:skillError?undefined:parseCareSkillStatus(skills),pets:pets.map(p=>({...p,care_status:states.get(p.id),welfare:scores.get(p.id),health:healthScores.get(p.id),life:stages.get(p.id),appearance:appearances.get(p.id),enrichment:training.get(p.id),personality:personalities.get(p.id)})),companionBenefit:benefitError?undefined:parseCompanionBenefitStatus(benefit)};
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
  const boarding=useMutation({
    retry:false,
    mutationFn:async()=>{
      if(!enabled || !profileId) throw new Error("Pet boarding is not enabled.");
      const {error}=await db.rpc("reconcile_pet_boarding",{p_profile_id:profileId});
      if(error) throw error;
    },
    onSuccess:()=>client.invalidateQueries({queryKey:key,exact:true}),
  });
  const care=useMutation({
    retry:false,
    mutationFn:async({petId,action}:{petId:string;action:PetCareAction}):Promise<boolean>=>{
      if(!enabled || !profileId) throw new Error("Pet care is not enabled.");
      const {data,error}=await db.rpc("perform_pet_basic_care",{p_profile_id:profileId,p_pet_id:petId,p_action:action});
      if(error) throw error;
      if(typeof data!=="boolean") throw new Error("Unconfirmed care result.");
      return data;
    },
    onSettled:()=>client.invalidateQueries({queryKey:key,exact:true}),
  });
  return {performCare:care.mutateAsync,reconcileBoarding:boarding.mutateAsync,enabled,pets:enabled?query.data?.pets:undefined,companionBenefit:enabled?query.data?.companionBenefit:undefined,careSkillStatus:enabled?query.data?.careSkillStatus:undefined,loading:enabled&&query.isLoading,failed:enabled&&query.isError,
    refresh:query.refetch,adopt:adopt.mutateAsync,rename:rename.mutateAsync};
}
