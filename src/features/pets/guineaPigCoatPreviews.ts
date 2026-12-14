/** Illustrative cosmetic options for the catalogue, not assigned pet traits.
 * No frequencies, rarity, genotype, eligibility or health effects are inferred.
 */
export const GUINEA_PIG_COAT_PREVIEWS={
  chocolate:{label:"Chocolate",coat:"#704b3c",face:"#79513f",light:"#9f7861",dark:"#48332d",patch:false},
  cream:{label:"Cream",coat:"#e7d3b1",face:"#efddc0",light:"#fff1dc",dark:"#a99478",patch:false},
  "black-white":{label:"Black and white",coat:"#38343d",face:"#403b43",light:"#f7f0e7",dark:"#26242b",patch:true},
  "ginger-white":{label:"Ginger and white",coat:"#c17b42",face:"#bc723a",light:"#fff3e2",dark:"#85502e",patch:true},
} as const;
export type GuineaPigCoatPreviewId=keyof typeof GUINEA_PIG_COAT_PREVIEWS;
export function getGuineaPigCoatPreview(id:unknown){
  return typeof id==="string"&&Object.prototype.hasOwnProperty.call(GUINEA_PIG_COAT_PREVIEWS,id)
    ? GUINEA_PIG_COAT_PREVIEWS[id as GuineaPigCoatPreviewId]:undefined;
}
