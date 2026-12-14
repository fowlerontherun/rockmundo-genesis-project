import { Button } from "@/components/ui/button";
import { canPerformPetCare, type OwnedPet, type PetCareAction } from "./petManagement";

export function PetWelfareCard({pet,busy,onCare}:{pet:OwnedPet;busy:boolean;onCare?:(action:PetCareAction)=>void}){
  if(pet.breed_id!=="hamster:syrian") return null;
  const welfare=pet.welfare;
  const health=pet.health;
  return <section className="my-3 space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4" aria-label={pet.name+" welfare"}>
    <h3 className="font-medium">Daily care</h3>
    {welfare?<dl className="space-y-2">
      {([["Nutrition",welfare.nutrition],["Happiness",welfare.happiness],["Bond",welfare.bond]] as const).map(([label,value])=><div key={label}>
        <div className="flex justify-between text-sm"><dt>{label}</dt><dd>{value}/100</dd></div>
        <progress className="h-2 w-full accent-primary" aria-label={label} max={100} value={value}/>
      </div>)}
    </dl>:<p className="text-sm text-muted-foreground">Welfare statistics unavailable — refresh to check.</p>}
    {health?<dl className="space-y-2">
      {([["Health",health.health],["Energy",health.energy]] as const).map(([label,value])=><div key={label}>
        <div className="flex justify-between text-sm"><dt>{label}</dt><dd>{value}/100</dd></div>
        <progress className="h-2 w-full accent-primary" aria-label={label} max={100} value={value}/>
      </div>)}
      <div className="text-sm"><dt>Last wellness check</dt><dd>{health.last_wellness_check_at?<time dateTime={health.last_wellness_check_at}>{new Date(health.last_wellness_check_at).toLocaleString()}</time>:"Not yet recorded"}</dd></div>
    </dl>:<p className="text-sm text-muted-foreground">Health and energy unavailable — refresh to check.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" className="min-h-10" disabled={busy||!onCare||!canPerformPetCare(pet,"feed")} onClick={()=>onCare?.("feed")}>Feed</Button>
      <Button type="button" size="sm" className="min-h-10" variant="outline" disabled={busy||!onCare||!canPerformPetCare(pet,"play")} onClick={()=>onCare?.("play")}>Play</Button>
      <Button type="button" size="sm" className="min-h-10" variant="outline" disabled={busy||!onCare||!canPerformPetCare(pet,"wellness_check")} onClick={()=>onCare?.("wellness_check")}>Wellness check</Button>
    </div>
    <p className="text-xs text-muted-foreground">Health is protected during the pilot. Wellness checks are free, once every 24 hours; they record a check, not a medical treatment.</p>
    {health&&!health.wellness_check_ready&&<p className="text-xs text-muted-foreground">Wellness check on cooldown.</p>}
    <p className="text-xs text-muted-foreground">Free basic care. Feeding has an 8-hour cooldown and play a 4-hour cooldown. Basic welfare is protected during inactivity.</p>
    {pet.care_status!=="approved_home"&&<p className="text-xs text-muted-foreground">Return to approved accommodation before personal care actions.</p>}
    {welfare&&pet.care_status==="approved_home"&&(!welfare.feed_ready||!welfare.play_ready)&&<p className="text-xs text-muted-foreground">{!welfare.feed_ready?"Feeding on cooldown. ":""}{!welfare.play_ready?"Play unavailable — resting or on cooldown.":""}</p>}
  </section>;
}
