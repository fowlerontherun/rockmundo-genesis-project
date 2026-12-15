import { PET_BREEDS } from "./catalog";
import { PET_PERSONALITIES,type PetPersonality } from "./petPersonality";

type Trait=PetPersonality["trait"];
type Pair=readonly [Trait,Trait];
/** Fictional gameplay tuning only, not real-world breed behaviour predictions.
 * Every trait remains possible. The existing Syrian pilot stays uniform.
 * No assignment, inheritance, adoption, or care logic consumes this preview.
 */
const FAVOURED_TRAITS:Readonly<Record<string,Pair>>={
  "dog:labrador":["playful","affectionate"],
  "dog:golden-retriever":["affectionate","calm"],
  "dog:border-collie":["curious","energetic"],
  "dog:beagle":["curious","playful"],
  "dog:poodle":["curious","affectionate"],
  "dog:greyhound":["calm","independent"],
  "dog:whippet":["calm","energetic"],
  "dog:cocker-spaniel":["affectionate","playful"],
  "dog:springer-spaniel":["energetic","curious"],
  "dog:jack-russell":["energetic","playful"],
  "dog:german-shepherd":["curious","calm"],
  "dog:great-dane":["calm","affectionate"],
  "dog:bernese":["calm","affectionate"],
  "dog:chihuahua":["affectionate","shy"],
  "dog:shetland-sheepdog":["curious","shy"],
  "dog:bichon":["playful","affectionate"],
  "dog:papillon":["energetic","curious"],
  "dog:dalmatian":["energetic","playful"],
  "dog:samoyed":["playful","affectionate"],
  "cat:domestic-shorthair":["curious","independent"],
  "cat:domestic-longhair":["calm","independent"],
  "cat:maine-coon":["affectionate","playful"],
  "cat:siamese":["affectionate","curious"],
  "cat:british-shorthair":["calm","independent"],
  "cat:ragdoll":["affectionate","calm"],
  "cat:russian-blue":["shy","calm"],
  "cat:birman":["affectionate","calm"],
  "cat:siberian":["playful","curious"],
  "cat:norwegian-forest":["independent","curious"],
  "cat:abyssinian":["energetic","curious"],
  "cat:burmese":["affectionate","playful"],
  "cat:tonkinese":["curious","playful"],
  "cat:turkish-angora":["energetic","independent"],
  "rabbit:mini-rex":["calm","curious"],
  "rabbit:rex":["calm","affectionate"],
  "rabbit:dutch":["playful","curious"],
  "rabbit:english-spot":["energetic","curious"],
  "rabbit:havana":["calm","shy"],
  "rabbit:flemish-giant":["calm","affectionate"],
  "guinea-pig:american":["calm","affectionate"],
  "guinea-pig:abyssinian":["curious","energetic"],
  "guinea-pig:peruvian":["shy","calm"],
  "guinea-pig:teddy":["curious","playful"],
  "guinea-pig:silkie":["calm","shy"],
  "hamster:roborovski":["energetic","shy"],
  "hamster:winter-white":["curious","playful"],
  "hamster:chinese":["independent","shy"],
};
export type TemperamentPreview={favoured:Pair|null;weights:Readonly<Record<Trait,number>>};
export function getBreedTemperamentPreview(breedId:string):TemperamentPreview|undefined{
  if(!PET_BREEDS.some(b=>b.id===breedId))return undefined;
  const favoured=Object.prototype.hasOwnProperty.call(FAVOURED_TRAITS,breedId)?FAVOURED_TRAITS[breedId]:null;
  const weights=Object.fromEntries((Object.keys(PET_PERSONALITIES) as Trait[]).map(trait=>[trait,favoured?(favoured.includes(trait)?20:12):1])) as Record<Trait,number>;
  return {favoured,weights};
}
