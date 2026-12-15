import { PET_PERSONALITIES,parsePetPersonality } from "./petPersonality";
import type { OwnedPet } from "./petManagement";
export function PetPersonalityDetails({pet}:{pet:OwnedPet}){
  if(pet.breed_id!=="hamster:syrian")return null;
  const personality=parsePetPersonality(pet.breed_id,pet.personality);
  if(!personality)return <p className="text-xs text-muted-foreground">Personality unavailable — refresh to check.</p>;
  const trait=PET_PERSONALITIES[personality.trait];
  return <div className="space-y-1">
    <p className="text-xs"><span className="text-muted-foreground">Personality: </span><span className="font-medium">{trait.label}</span></p>
    <p className="text-xs text-muted-foreground">{trait.description}</p>
  </div>;
}
