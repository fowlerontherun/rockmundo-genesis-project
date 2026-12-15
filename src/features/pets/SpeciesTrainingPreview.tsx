import type { PetSpecies } from "./catalog";
import { getSpeciesTrainingPlan,getTrainingLearningSkill,TRAINING_FOCUS_LABELS } from "./animalTrainingPlan";
import { SPECIES_LABELS } from "./housingPreview";

export function SpeciesTrainingPreview({species}:{species:PetSpecies}){
  const activities=getSpeciesTrainingPlan(species);
  if(!activities.length)return null;
  return <details className="rounded-md border p-3">
    <summary className="cursor-pointer font-medium">{SPECIES_LABELS[species]} — planned training ({activities.length})</summary>
    <p className="mt-2 text-sm text-muted-foreground">Fictional activity previews. These are not separate playable sessions or XP awards.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {activities.map(a=><article key={a.id} className="space-y-2 rounded border p-3">
        <h3 className="font-medium text-sm">{a.name}</h3>
        <p className="text-xs text-muted-foreground">{a.description}</p>
        <dl className="space-y-1 text-xs">
          <div><dt className="font-medium">Planned focus</dt><dd>{TRAINING_FOCUS_LABELS[a.focus]}</dd></div>
          <div><dt className="font-medium">Related learning</dt><dd>{getTrainingLearningSkill(a)?.name??"Unavailable"}</dd></div>
          <div><dt className="font-medium">Welfare requirement</dt><dd>{a.welfare}</dd></div>
        </dl>
      </article>)}
    </div>
    {species==="hamster"&&<p className="mt-2 text-xs text-muted-foreground">The Syrian pilot's existing ordinary play progression remains unchanged.</p>}
  </details>;
}
