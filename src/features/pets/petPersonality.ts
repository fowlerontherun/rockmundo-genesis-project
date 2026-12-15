/** Versioned server-assigned descriptive traits; not gameplay modifiers. */
export const PET_PERSONALITIES={
  playful:{label:"Playful",description:"Enjoys engaging with its surroundings."},
  curious:{label:"Curious",description:"An inquisitive little explorer."},
  shy:{label:"Shy",description:"Prefers gentle, unhurried interactions."},
  affectionate:{label:"Affectionate",description:"A companion with a sociable disposition."},
  independent:{label:"Independent",description:"Enjoys exploring at its own pace."},
  energetic:{label:"Energetic",description:"Has a lively disposition."},
  calm:{label:"Calm",description:"Has a relaxed disposition."},
} as const;
export type PetPersonality={trait:keyof typeof PET_PERSONALITIES;assignment_version:1};
export function parsePetPersonality(breedId:string,value:unknown):PetPersonality|undefined{
  if(breedId!=="hamster:syrian"||!value||typeof value!=="object")return undefined;
  const {trait,assignment_version}=value as Record<string,unknown>;
  if(assignment_version!==1||typeof trait!=="string"||!Object.prototype.hasOwnProperty.call(PET_PERSONALITIES,trait))return undefined;
  return {trait:trait as PetPersonality["trait"],assignment_version:1};
}
