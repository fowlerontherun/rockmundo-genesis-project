import { useState } from "react";
import { PET_BREEDS } from "./catalog";
import { DogPortrait } from "./DogPortrait";
import crosses from "./dogCrosses.json";

const names = new Map(PET_BREEDS.map(breed => [breed.id, breed.name]));

export function DogCrossPreview() {
  const [selected, setSelected] = useState(crosses[0].name);
  const cross = crosses.find(item => item.name === selected) ?? crosses[0];
  return (
    <details className="rounded-md border p-3">
      <summary className="cursor-pointer font-medium">Explore {crosses.length} dog crosses</summary>
      <div className="mt-3 grid items-center gap-4 sm:grid-cols-[9rem_1fr]">
        <DogPortrait breedId={cross.shape} coatBreedId={cross.coat} name={cross.name} className="mx-auto max-w-36" />
        <div className="min-w-0 space-y-2">
          <label className="block text-sm">Crossbreed preview
            <select value={selected} onChange={event => setSelected(event.target.value)}
              className="mt-1 block w-full rounded-md border bg-background px-3 py-2">
              {crosses.map(item => <option key={item.name}>{item.name}</option>)}
            </select>
          </label>
          <p aria-live="polite" className="text-sm">{names.get(cross.shape)} × {names.get(cross.coat)}</p>
          <p className="text-xs text-muted-foreground">This illustration combines the first breed’s shape with the second breed’s coat. Dog breeding is unavailable.</p>
        </div>
      </div>
    </details>
  );
}
