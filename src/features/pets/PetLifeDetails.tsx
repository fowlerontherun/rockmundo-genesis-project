import { PetIndividualPortrait,PetCoatDetails } from "./PetIndividualPortrait";
import { PetPersonalityDetails } from "./PetPersonalityDetails";
import { formatPetGameAge,isPetMemorial,petBreedLabel,type OwnedPet } from "./petManagement";

const stageNames={young:"Young",adult:"Adult",senior:"Senior",memorial:"In memory",calendar_review_required:"Calendar review required"} as const;
export function PetLifeDetails({pet}:{pet:OwnedPet}){
  const life=pet.life;
  if(!life) return <p className="text-sm text-muted-foreground">Age and birthday unavailable — refresh to check.</p>;
  return <dl className="grid grid-cols-2 gap-2 text-sm my-2">
    <div><dt className="text-muted-foreground">Life stage</dt><dd>{stageNames[life.life_stage]}</dd></div>
    <div><dt className="text-muted-foreground">Age</dt><dd>{life.age_game_days===null?"Awaiting calendar review":formatPetGameAge(life.age_game_days)}</dd></div>
    <div><dt className="text-muted-foreground">Birthday</dt><dd>Game month {life.birthday_game_month}, day {life.birthday_game_day}</dd></div>
    {!isPetMemorial(pet)&&<div><dt className="text-muted-foreground">Typical breed lifespan</dt><dd>{life.lifespan_min_game_days/360}–{life.lifespan_max_game_days/360} game years</dd></div>}
  </dl>;
}
export function PetMemorialGallery({pets}:{pets:OwnedPet[]}){
  if(!pets.length) return null;
  return <section aria-label="In memory" className="space-y-3">
    <h3 className="font-semibold">In memory</h3>
    <p className="text-sm text-muted-foreground">Remember your previous companions. Memorials do not take up adoption space.</p>
    <ul className="grid gap-2 sm:grid-cols-2">{pets.map(p=><li key={p.id} className="rounded-md border p-3">
      <PetIndividualPortrait pet={p} className="max-w-20 mb-2"/>
      <p className="font-medium">{p.name}</p>
      <p className="text-sm text-muted-foreground">{petBreedLabel(p.breed_id)}</p><PetCoatDetails pet={p}/><PetPersonalityDetails pet={p}/>
      {p.memorial_age_game_days!=null&&<p className="text-sm">Age at passing: {formatPetGameAge(p.memorial_age_game_days)}</p>}
      {p.memorialized_at&&<p className="text-sm">Remembered since <time dateTime={p.memorialized_at}>{new Date(p.memorialized_at).toLocaleDateString()}</time></p>}
    </li>)}</ul>
  </section>;
}
