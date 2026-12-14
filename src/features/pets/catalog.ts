/** Phase 1 seed candidates. Not a live catalog or an aging engine. */
// Default preview rate only; runtime uses the canonical server calendar.
export const ANIMAL_YEAR_DAYS = 120;
export type PetSpecies = "dog" | "cat" | "rabbit" | "guinea-pig" | "hamster";
export type PetBreed = Readonly<{ id: string; name: string; species: PetSpecies; lifespanYears: readonly [number, number] }>;
const group = (species: PetSpecies, rows: readonly (readonly [string, string, number, number])[]): PetBreed[] =>
  rows.map(([id,name,min,max]) => ({id: species + ":" + id,name,species,lifespanYears:[min,max]}));
/** Approximate design parameters, pending breed/welfare and calendar review. */
export const PET_BREEDS: readonly PetBreed[] = [
  ...group("dog", [
    ["labrador","Labrador Retriever",10,13],["golden-retriever","Golden Retriever",10,13],
    ["border-collie","Border Collie",12,15],["beagle","Beagle",12,15],
    ["poodle","Poodle",12,15],["greyhound","Greyhound",10,14],
    ["whippet","Whippet",12,15],["cocker-spaniel","Cocker Spaniel",12,15],
    ["springer-spaniel","English Springer Spaniel",12,14],["jack-russell","Jack Russell Terrier",13,16],
    ["german-shepherd","German Shepherd",9,13],["great-dane","Great Dane",8,10],
    ["bernese","Bernese Mountain Dog",7,10],["chihuahua","Chihuahua",12,16],
    ["shetland-sheepdog","Shetland Sheepdog",12,14],["bichon","Bichon Frise",12,15],
    ["papillon","Papillon",13,16],["dalmatian","Dalmatian",11,14],
    ["samoyed","Samoyed",12,14],["mixed","Mixed-breed Dog",10,15],
  ]),
  ...group("cat", [
    ["domestic-shorthair","Domestic Shorthair",12,18],["domestic-longhair","Domestic Longhair",12,18],
    ["maine-coon","Maine Coon",12,15],["siamese","Siamese",12,18],
    ["british-shorthair","British Shorthair",12,16],["ragdoll","Ragdoll",12,16],
    ["russian-blue","Russian Blue",12,18],["birman","Birman",12,16],
    ["siberian","Siberian",12,16],["norwegian-forest","Norwegian Forest Cat",12,16],
    ["abyssinian","Abyssinian",12,15],["burmese","Burmese",12,16],
    ["tonkinese","Tonkinese",12,16],["turkish-angora","Turkish Angora",12,16],
  ]),
  ...group("rabbit", [
    ["mini-rex","Mini Rex",8,12],["rex","Rex",7,10],["dutch","Dutch Rabbit",8,12],
    ["english-spot","English Spot",8,12],["havana","Havana",8,12],
    ["flemish-giant","Flemish Giant",5,8],["mixed","Mixed-breed Rabbit",8,12],
  ]),
  ...group("guinea-pig", [
    ["american","American Guinea Pig",5,7],["abyssinian","Abyssinian Guinea Pig",5,7],
    ["peruvian","Peruvian Guinea Pig",5,7],["teddy","Teddy Guinea Pig",5,7],
    ["silkie","Silkie Guinea Pig",5,7],
  ]),
  ...group("hamster", [
    ["syrian","Syrian Hamster",2,3],["roborovski","Roborovski Hamster",2,3],
    ["winter-white","Winter White Dwarf Hamster",1.5,3],["chinese","Chinese Hamster",2,3],
  ]),
];
export function plannedLifespanDays(breed: PetBreed): readonly [number,number] {
  return [breed.lifespanYears[0]*ANIMAL_YEAR_DAYS,breed.lifespanYears[1]*ANIMAL_YEAR_DAYS];
}
