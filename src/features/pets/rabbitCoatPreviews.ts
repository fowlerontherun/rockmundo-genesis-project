/** Catalogue-only colour examples, not genotype, rarity or ownership options.
 * English Spot keeps its light ground colour; Dutch retains its white markings.
 */
export const RABBIT_COAT_PREVIEWS={
  black:{label:"Black",coat:"#414149",light:"#77727a",dark:"#27262e",mark:"#38363d"},
  blue:{label:"Blue-grey",coat:"#8195a7",light:"#bcc9d1",dark:"#506477",mark:"#60798c"},
  chocolate:{label:"Chocolate",coat:"#795442",light:"#c19c81",dark:"#51362f",mark:"#704938"},
  fawn:{label:"Fawn",coat:"#cdaa79",light:"#f2dcaf",dark:"#8e704e",mark:"#bb935e"},
} as const;
export type RabbitCoatPreviewId=keyof typeof RABBIT_COAT_PREVIEWS;
export function getRabbitCoatPreview(id:unknown){
  return typeof id==="string"&&Object.prototype.hasOwnProperty.call(RABBIT_COAT_PREVIEWS,id)
    ? RABBIT_COAT_PREVIEWS[id as RabbitCoatPreviewId]:undefined;
}
