import { getBreedTemperamentPreview } from "./breedTemperament";
import { PET_PERSONALITIES,type PetPersonality } from "./petPersonality";

export function BreedTemperamentPreview({breedId}:{breedId:string}){
  const preview=getBreedTemperamentPreview(breedId);
  if(!preview)return null;
  const total=Object.values(preview.weights).reduce((a,b)=>a+b,0);
  return <details className="mt-2 rounded-md border p-2 text-xs">
    <summary className="cursor-pointer font-medium">Planned temperament</summary>
    <p className="mt-1 text-muted-foreground">{preview.favoured?preview.favoured.map(t=>PET_PERSONALITIES[t].label).join(" and ")+" slightly favoured.":"All seven traits equally likely."}</p>
    <dl className="mt-2 space-y-1">{(Object.keys(preview.weights) as PetPersonality["trait"][]).map(t=><div key={t} className="flex items-center justify-between gap-2"><dt>{PET_PERSONALITIES[t].label}</dt><dd>{(100*preview.weights[t]/total).toFixed(preview.favoured?0:1)}%</dd></div>)}</dl>
    <p className="mt-2 text-muted-foreground">Fictional game balance, not a real-world breed prediction. Preview only; no effect on adoption or care.</p>
  </details>;
}
