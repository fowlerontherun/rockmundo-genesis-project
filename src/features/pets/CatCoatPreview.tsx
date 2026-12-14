import { useId,useState } from "react";
import { CatPortrait } from "./CatPortrait";
import { catCoatOptions,getCatCoatPreview } from "./catCoatPreviews";
import type { PetBreed } from "./catalog";

export function CatCoatPreview({breed}:{breed:PetBreed}){
  const [coat,setCoat]=useState("");
  const controlId=useId();
  if(breed.species!=="cat")return null;
  return <div className="space-y-2">
    <CatPortrait breedId={breed.id} name={breed.name} className="mb-2 max-w-48 mx-auto" previewCoat={coat}/>
    <label className="block text-xs text-muted-foreground" htmlFor={controlId}>Preview coat — {breed.name}</label>
    <select id={controlId} value={coat} onChange={e=>setCoat(getCatCoatPreview(breed.id,e.target.value)?e.target.value:"")} className="w-full rounded-md border bg-background px-2 py-1 text-sm">
      <option value="">Breed example</option>
      {Object.entries(catCoatOptions(breed.id)).map(([id,variant])=><option key={id} value={id}>{variant.label}</option>)}
    </select>
    <p className="text-xs text-muted-foreground">Illustration only — not an adoption or genetics choice.</p>
  </div>;
}
