import { PET_BREEDS } from "./catalog";
import type { PetAppearance } from "./petAppearance";
import type { PetEnrichment } from "./petEnrichment";
import type { PetPersonality } from "./petPersonality";

export type PetCareStatus = "approved_home" | "temporary_care_required" | "temporary_boarding" | "return_home_available";
export type PetCareAction = "feed" | "play" | "wellness_check";
export type PetHealth = {health:number; energy:number; wellness_check_ready:boolean; last_wellness_check_at:string|null};
export type PetWelfare = {nutrition:number; happiness:number; bond:number; feed_ready:boolean; play_ready:boolean};
export type PetLifeStage = {age_game_days:number|null; life_stage:"young"|"adult"|"senior"|"memorial"|"calendar_review_required"; birthday_game_month:number; birthday_game_day:number; lifespan_min_game_days:number; lifespan_max_game_days:number; calendar_aligned:boolean};
export type OwnedPet = {id:string; profile_id:string; breed_id:string; name:string; adopted_at:string; care_status?:PetCareStatus; welfare?:PetWelfare; health?:PetHealth; memorialized_at?:string|null; memorial_age_game_days?:number|null; life?:PetLifeStage; appearance?:PetAppearance; enrichment?:PetEnrichment; personality?:PetPersonality};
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

/** Invalid or missing server scores must never look like healthy pets. */
export function parsePetWelfare(value:unknown):PetWelfare|undefined {
  if(!value || typeof value!=="object") return undefined;
  const row=value as Record<string,unknown>;
  const {nutrition,happiness,bond,feed_ready,play_ready}=row;
  const score=(n:unknown):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=100;
  if(!score(nutrition)||!score(happiness)||!score(bond)||typeof feed_ready!=="boolean"||typeof play_ready!=="boolean") return undefined;
  return {nutrition,happiness,bond,feed_ready,play_ready};
}

export function canPerformPetCare(pet:OwnedPet,action:PetCareAction):boolean {
  if(isPetMemorial(pet) || pet.breed_id!=="hamster:syrian" || pet.care_status!=="approved_home") return false;
  if(action==="wellness_check") return pet.health?.wellness_check_ready===true;
  return (action==="feed"?pet.welfare?.feed_ready:pet.welfare?.play_ready)===true;
}

export function parsePetHealth(value:unknown):PetHealth|undefined {
  if(!value || typeof value!=="object") return undefined;
  const {health,energy,wellness_check_ready,last_wellness_check_at}=value as Record<string,unknown>;
  const score=(n:unknown):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=100;
  if(!score(health)||!score(energy)||typeof wellness_check_ready!=="boolean") return undefined;
  if(last_wellness_check_at!==null&&(typeof last_wellness_check_at!=="string"||!Number.isFinite(Date.parse(last_wellness_check_at)))) return undefined;
  return {health,energy,wellness_check_ready,last_wellness_check_at:typeof last_wellness_check_at === 'string' ? last_wellness_check_at : null};
}

export function isPetMemorial(pet:OwnedPet):boolean {
  return pet.memorialized_at!=null || pet.life?.life_stage==="memorial";
}

export function parsePetLifeStage(value:unknown):PetLifeStage|undefined {
  if(!value || typeof value!=="object") return undefined;
  const {age_game_days,life_stage,birthday_game_month,birthday_game_day,lifespan_min_game_days,lifespan_max_game_days,calendar_aligned}=value as Record<string,unknown>;
  const int=(n:unknown,min:number,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
  if(life_stage!=="young"&&life_stage!=="adult"&&life_stage!=="senior"&&life_stage!=="memorial"&&life_stage!=="calendar_review_required") return undefined;
  if(!int(birthday_game_month,1,12)||!int(birthday_game_day,1,30)||!int(lifespan_min_game_days,1)||!int(lifespan_max_game_days,lifespan_min_game_days)||typeof calendar_aligned!=="boolean") return undefined;
  if(life_stage==="calendar_review_required"){
    if(age_game_days!==null||calendar_aligned) return undefined;
  }else if(!int(age_game_days,0)||!calendar_aligned) return undefined;
  return {age_game_days:age_game_days as number|null,life_stage,birthday_game_month,birthday_game_day,lifespan_min_game_days,lifespan_max_game_days,calendar_aligned};
}

export function formatPetGameAge(days:number):string {
  const years=Math.floor(days/360), months=Math.floor(days%360/30), rest=days%30;
  return [years?years+" game year"+(years===1?"":"s"):"",months?months+" month"+(months===1?"":"s"):"",rest?rest+" day"+(rest===1?"":"s"):""].filter(Boolean).join(", ") || "0 game days";
}
