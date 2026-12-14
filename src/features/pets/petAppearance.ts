/** Server-assigned cosmetic variants, version 1. No client-side allocation. */
export const SYRIAN_COATS = {
  golden:{label:"Golden",coat:"#c58944",light:"#f7e1b5",dark:"#925b31",banded:false},
  cream:{label:"Cream",coat:"#e9d5ae",light:"#fff4dc",dark:"#ad9476",banded:false},
  cinnamon:{label:"Cinnamon",coat:"#b96942",light:"#efd0a7",dark:"#87492f",banded:false},
  black:{label:"Black",coat:"#39353d",light:"#5b535d",dark:"#252229",banded:false},
  "golden-banded":{label:"Golden banded",coat:"#c58944",light:"#f7e1b5",dark:"#925b31",banded:true},
  "cream-banded":{label:"Cream banded",coat:"#e9d5ae",light:"#fff4dc",dark:"#ad9476",banded:true},
} as const;
export type SyrianCoatId=keyof typeof SYRIAN_COATS;
export type PetAppearance={variant_id:SyrianCoatId;artwork_version:1};
export function parsePetAppearance(breedId:string,value:unknown):PetAppearance|undefined{
  if(breedId!=="hamster:syrian"||!value||typeof value!=="object")return undefined;
  const {variant_id,artwork_version}=value as Record<string,unknown>;
  if(artwork_version!==1||typeof variant_id!=="string"||!Object.prototype.hasOwnProperty.call(SYRIAN_COATS,variant_id))return undefined;
  return {variant_id:variant_id as SyrianCoatId,artwork_version:1};
}
