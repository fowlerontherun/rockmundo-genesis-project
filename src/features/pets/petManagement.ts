import { PET_BREEDS } from "./catalog";

export type PetCareStatus = "approved_home" | "temporary_care_required" | "temporary_boarding" | "return_home_available";
export type OwnedPet = {id:string; profile_id:string; breed_id:string; name:string; adopted_at:string; care_status?:PetCareStatus};
export type AdoptionRequest = {breedId:string; name:string; requestId:string};

/** Match the SQL candidate's ASCII-space trim and character limit. */
export function normalizePetName(value:string):string|null {
  const name=value.replace(/^ +| +$/g,"");
  const chars=Array.from(name);
  if(chars.length<1 || chars.length>40 || chars.some(c=>{
    const n=c.codePointAt(0)!;
    return n<32 || (n>=127 && n<=159);
  })) return null;
  return name;
}

/** Keep the original request identity when retrying the exact same payload. */
export function prepareAdoptionRequest(previous:AdoptionRequest|null,breedId:string,input:string,newId:()=>string):AdoptionRequest {
  const name=normalizePetName(input);
  if(!name || !PET_BREEDS.some(b=>b.id===breedId)) throw new Error("Choose a breed and enter a valid pet name.");
  return previous?.breedId===breedId && previous.name===name ? previous : {breedId,name,requestId:newId()};
}

export function petBreedLabel(breedId:string):string {
  return PET_BREEDS.find(b=>b.id===breedId)?.name ?? "Unknown breed";
}
