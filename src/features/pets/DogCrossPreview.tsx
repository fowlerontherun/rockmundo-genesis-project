import { useState } from "react";
import { PET_BREEDS } from "./catalog";
import { DogPortrait } from "./DogPortrait";
import crosses from "./dogCrosses.json";

const names = new Map(PET_BREEDS.map(breed => [breed.id, breed.name]));

export function DogCrossPreview() {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(crosses[0].name);
  const cross = crosses.find(item => item.name === selected) ?? crosses[0];
  return (
    <details className="rounded-md border p-3" onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary className="cursor-pointer py-2 font-medium">Explore {crosses.length} dog crosses</summary>
      <div className="mt-3 grid items-center gap-4 md:grid-cols-[18rem_1fr]">
        <div className="grid grid-cols-2 gap-2">
          {expanded && [[cross.shape, cross.coat], [cross.coat, cross.shape]].map(([shape, coat]) => (
            <figure key={shape} className="text-center">
              <DogPortrait breedId={shape} coatBreedId={coat} name={cross.name + " with " + names.get(coat) + " coat"} />
              <figcaption className="mt-1 text-xs text-muted-foreground">
                {names.get(shape)} shape · {names.get(coat)} coat
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="min-w-0 space-y-2">
          <label className="block text-sm">Crossbreed preview
            <select value={selected} onChange={event => setSelected(event.target.value)}
              className="mt-1 block w-full rounded-md border bg-background px-3 py-2">
              {crosses.map(item => <option key={item.name}>{item.name}</option>)}
            </select>
          </label>
          <p aria-live="polite" className="text-sm">{names.get(cross.shape)} × {names.get(cross.coat)}</p>
          <p className="text-xs text-muted-foreground">Each puppy has an equal chance of either appearance in this game preview. Dog breeding is unavailable.</p>
        </div>
      </div>
    </details>
  );
}
