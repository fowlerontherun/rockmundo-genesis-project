import { useId,useState } from "react";
import { RabbitPortrait } from "./RabbitPortrait";
import { RABBIT_COAT_PREVIEWS,getRabbitCoatPreview } from "./rabbitCoatPreviews";
import type { PetBreed } from "./catalog";

export function RabbitCoatPreview({breed}:{breed:PetBreed}){
  const [coat,setCoat]=useState("");
  const controlId=useId();
  if(breed.species!=="rabbit")return null;
  return <div className="space-y-2">
    <RabbitPortrait breedId={breed.id} name={breed.name} className="mb-2 max-w-48 mx-auto" previewCoat={coat}/>
    <label className="block text-xs text-muted-foreground" htmlFor={controlId}>Preview coat — {breed.name}</label>
    <select id={controlId} value={coat} onChange={e=>setCoat(getRabbitCoatPreview(e.target.value)?e.target.value:"")} className="w-full rounded-md border bg-background px-2 py-1 text-sm">
      <option value="">Breed example</option>
      {Object.entries(RABBIT_COAT_PREVIEWS).map(([id,variant])=><option key={id} value={id}>{variant.label}</option>)}
    </select>
    <p className="text-xs text-muted-foreground">Illustration only — not an adoption or genetics choice.</p>
  </div>;
}
