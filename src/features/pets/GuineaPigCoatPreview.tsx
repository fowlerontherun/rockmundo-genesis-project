import { useId,useState } from "react";
import { GuineaPigPortrait } from "./GuineaPigPortrait";
import { GUINEA_PIG_COAT_PREVIEWS,getGuineaPigCoatPreview } from "./guineaPigCoatPreviews";
import type { PetBreed } from "./catalog";

export function GuineaPigCoatPreview({breed}:{breed:PetBreed}){
  const [coat,setCoat]=useState("");
  const controlId=useId();
  if(breed.species!=="guinea-pig")return null;
  return <div className="space-y-2">
    <GuineaPigPortrait breedId={breed.id} name={breed.name} className="mb-2 max-w-48 mx-auto" previewCoat={coat}/>
    <label className="block text-xs text-muted-foreground" htmlFor={controlId}>Preview coat — {breed.name}</label>
    <select id={controlId} value={coat} onChange={e=>setCoat(getGuineaPigCoatPreview(e.target.value)?e.target.value:"")} className="w-full rounded-md border bg-background px-2 py-1 text-sm">
      <option value="">Breed example</option>
      {Object.entries(GUINEA_PIG_COAT_PREVIEWS).map(([id,variant])=><option key={id} value={id}>{variant.label}</option>)}
    </select>
    <p className="text-xs text-muted-foreground">Illustration only — not an adoption or genetics choice.</p>
  </div>;
}
