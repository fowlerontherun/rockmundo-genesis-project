import { isPetMemorial,parsePetLifeStage,type OwnedPet } from "./petManagement";

export type PortraitAgeStage="young"|"adult"|"senior"|"unknown";

/** Use the authoritative life stage, never real-world time or adoption date.
 * Memorials use the frozen age and the same Syrian pilot thresholds as SQL.
 * Missing or inconsistent calendar data must not invent an age.
 */
export function petPortraitAgeStage(pet:OwnedPet):PortraitAgeStage{
  if(pet.breed_id!=="hamster:syrian")return "unknown";
  const life=parsePetLifeStage(pet.life);
  if(!life||!life.calendar_aligned)return "unknown";
  if(isPetMemorial(pet)){
    const age=pet.memorial_age_game_days;
    if(life.life_stage!=="memorial"||typeof age!=="number"||!Number.isSafeInteger(age)||age<0||age!==life.age_game_days)return "unknown";
    if(age<120)return "young";
    return age<Math.ceil(life.lifespan_min_game_days*.75)?"adult":"senior";
  }
  if(life.life_stage==="young"||life.life_stage==="adult"||life.life_stage==="senior")return life.life_stage;
  return "unknown";
}

export const PORTRAIT_AGE_STYLE={
  young:{scale:.84,headScale:1.09,eyeScale:1.13,senior:false},
  adult:{scale:1,headScale:1,eyeScale:1,senior:false},
  senior:{scale:.94,headScale:1,eyeScale:.94,senior:true},
  unknown:{scale:1,headScale:1,eyeScale:1,senior:false},
} as const;
