import { PetBreedPortrait } from "./PetBreedPortrait";
import { parsePetAppearance,SYRIAN_COATS } from "./petAppearance";
import type { OwnedPet } from "./petManagement";
import { petPortraitAgeStage,PORTRAIT_AGE_STYLE } from "./petPortraitAge";

/** The same versioned coat is shown in My Pets and the memorial gallery.
 * Unknown or absent records remain representative breed art, never invented traits.
 */
export function PetIndividualPortrait({pet,className=""}:{pet:OwnedPet;className?:string}){
  const appearance=parsePetAppearance(pet.breed_id,pet.appearance);
  if(!appearance)return <PetBreedPortrait breedId={pet.breed_id} className={className}/>;
  const a=SYRIAN_COATS[appearance.variant_id];
  const stage=petPortraitAgeStage(pet),style=PORTRAIT_AGE_STYLE[stage];
  const stageLabel=stage==="unknown"?"":" · "+stage;
  return <svg viewBox="0 0 160 144" role="img" aria-label={pet.name+" — "+a.label+" Syrian hamster"+stageLabel} className={"aspect-square w-full rounded-md bg-muted/30 "+className}>
    <rect width="160" height="144" rx="12" fill="#e6e5db"/>
    <ellipse cx="80" cy="123" rx="55" ry="8" fill="#c1b9a7" opacity=".6"/>
    <g transform={style.scale===1?undefined:`translate(80 123) scale(${style.scale}) translate(-80 -123)`}>
    <path d="M35 106 Q21 88 32 65 Q42 42 79 43 Q116 43 128 66 Q141 88 124 107 Q110 121 79 121 Q49 121 35 106Z" fill={a.coat} stroke={a.dark} strokeWidth="2"/>
    {a.banded&&<path d="M30 84 Q80 105 130 84 Q134 95 123 109 Q80 129 37 109 Q25 97 30 84Z" fill="#fff9ec"/>}
    <ellipse cx="56" cy="115" rx="13" ry="6" fill={a.light}/>
    <ellipse cx="104" cy="115" rx="13" ry="6" fill={a.light}/>
    <g transform={style.headScale===1?undefined:`translate(80 74) scale(${style.headScale}) translate(-80 -74)`}>
    {[48,112].map(x=><g key={x}><circle cx={x} cy="39" r="16" fill={a.coat} stroke={a.dark} strokeWidth="2"/><circle cx={x} cy="40" r="11" fill="#d7a787"/></g>)}
    <ellipse cx="80" cy="74" rx="42" ry="37" fill={a.coat} stroke={a.dark} strokeWidth="2"/>
    <path d="M43 77 Q52 94 80 100 Q108 94 117 77 L113 101 Q80 119 47 101Z" fill={a.light}/>
    {[62,98].map(x=><g key={x}><ellipse cx={x} cy="76" rx={5*style.eyeScale} ry={6*style.eyeScale} fill="#16141a"/><circle cx={x-1.5} cy="74" r="1.5" fill="#fff"/></g>)}
    {style.senior&&<g fill="none" stroke="#d4c6b9" strokeWidth="2.6" strokeLinecap="round" opacity=".85"><path d="M48 86 Q53 92 61 93 M112 86 Q107 92 99 93 M55 56 l5 4 M105 56 l-5 4"/></g>}
    <ellipse cx="80" cy="91" rx="5" ry="3.5" fill="#a46d70"/>
    <path d="M80 94 L80 97 M80 97 Q76 101 72 97 M80 97 Q84 101 88 97" stroke={appearance.variant_id==="black"?"#ded5d7":"#70544b"} strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <g stroke={appearance.variant_id==="black"?"#c4b8c0":a.dark} strokeWidth="1" opacity=".7" strokeLinecap="round"><path d="M65 93 L49 88 M65 97 L48 98 M95 93 L111 88 M95 97 L112 98"/></g>
    </g>
    </g>
  </svg>;
}

export function PetCoatDetails({pet}:{pet:OwnedPet}){
  if(pet.breed_id!=="hamster:syrian")return null;
  const appearance=parsePetAppearance(pet.breed_id,pet.appearance);
  return <p className="text-xs text-muted-foreground">{appearance?"Coat: "+SYRIAN_COATS[appearance.variant_id].label:"Individual coat unavailable — breed illustration shown."}</p>;
}
