import { DogCrossPreview } from "./DogCrossPreview";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PET_BREEDS, type PetSpecies } from "./catalog";
import { PetBreedPortrait } from "./PetBreedPortrait";
import { AnimalSkillPlanPreview } from "./AnimalSkillPlanPreview";
import { AnimalLessonPreview } from "./AnimalLessonPreview";
import { GuineaPigCoatPreview } from "./GuineaPigCoatPreview";
import { RabbitCoatPreview } from "./RabbitCoatPreview";
import { CatCoatPreview } from "./CatCoatPreview";
import { DogCoatPreview } from "./DogCoatPreview";
import { BreedTemperamentPreview } from "./BreedTemperamentPreview";
import { SpeciesTrainingPreview } from "./SpeciesTrainingPreview";
import { SPECIES_LABELS, type HousingPreviewResult } from "./housingPreview";

export function PetCataloguePreview({housing}: {housing: HousingPreviewResult}) {
  const [species,setSpecies] = useState<PetSpecies>("dog");
  const [search,setSearch] = useState("");
  const breeds = PET_BREEDS.filter(b => b.species === species && b.name.toLowerCase().includes(search.trim().toLowerCase()));
  const housingText: Record<HousingPreviewResult,string> = {
    unknown: "Housing information unavailable. No eligibility can be determined.",
    "no-home": "No verified primary home or active rental found in your current country.",
    "review-required": "A home or active rental was found. Pet permissions, space and welfare must still be checked.",
  };
  return <Card>
    <CardHeader>
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>Animal Kingdom</CardTitle><Badge variant="outline">Admin preview</Badge>
      </div>
      <CardDescription>Browse planned companion animals. Adoption and care are not available yet.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <section aria-label="Pet housing preview" className="rounded-md border p-3">
        <h3 className="font-medium">Your current housing</h3>
        <p className="text-sm text-muted-foreground">{housingText[housing]}</p>
        <p className="text-xs text-muted-foreground">This preview does not grant adoption eligibility.</p>
      </section>
      <AnimalSkillPlanPreview/>
      <AnimalLessonPreview/>
      <div role="group" aria-label="Animal species" className="flex flex-wrap gap-2">
        {(Object.keys(SPECIES_LABELS) as PetSpecies[]).map(key => <button key={key} type="button"
          aria-pressed={species===key} onClick={()=>{setSpecies(key);setSearch("");}}
          className={"rounded-md border px-3 py-2 text-sm "+(species===key?"bg-primary text-primary-foreground":"bg-background")}>
          {SPECIES_LABELS[key]}
        </button>)}
      </div>
      <SpeciesTrainingPreview species={species}/>
      {species==="dog" && <DogCrossPreview/>}
      <label className="block text-sm">Find a breed
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search breeds"
          className="mt-1 block w-full rounded-md border bg-background px-3 py-2"/>
      </label>
      <p className="text-sm text-muted-foreground" aria-live="polite">{breeds.length} catalogue entries</p>
      {breeds.length===0 ? <p>No matching breeds.</p> :
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {breeds.map(b=><li key={b.id} className="rounded-md border p-3">
            {b.species==="guinea-pig"?<GuineaPigCoatPreview breed={b}/>:b.species==="rabbit"?<RabbitCoatPreview breed={b}/>:b.species==="cat"?<CatCoatPreview breed={b}/>:b.species==="dog"?<DogCoatPreview breed={b}/>:<PetBreedPortrait breedId={b.id} className="mb-2 max-w-48 mx-auto"/>}
            <p className="font-medium">{b.name}</p>
            <p className="text-sm text-muted-foreground">Planned lifespan: {b.lifespanYears[0]}–{b.lifespanYears[1]} animal years</p>
            <BreedTemperamentPreview breedId={b.id}/>
            <p className="text-xs text-muted-foreground">Not available for adoption</p>
          </li>)}
        </ul>}
    </CardContent>
  </Card>;
}
