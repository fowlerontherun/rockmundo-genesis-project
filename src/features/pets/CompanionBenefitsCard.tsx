import type { CompanionBenefitStatus } from "./companionBenefits";

const signed=(n:number)=>n>0?"+"+n:String(n);
export function CompanionBenefitsCard({benefit}:{benefit?:CompanionBenefitStatus}){
  return <section aria-label="Companion benefits" className="space-y-2 rounded-md border p-3">
    <h3 className="font-medium">Companion benefits</h3>
    <p className="text-sm text-muted-foreground">Play with a recently fed companion at an approved home to earn modest wellness benefits. A stronger bond can increase the reward.</p>
    <p className="text-sm">{!benefit?"Benefit status unavailable — refresh to check.":benefit.status==="disabled"?"Companion rewards are not enabled.":benefit.status==="cooldown"?"Daily companion reward already earned.":benefit.status==="wellness_cap"?"Daily wellness limit reached.":"Within daily reward limits — successful eligible play is still required."}</p>
    {benefit?.status==="cooldown"&&benefit.next_reward_at&&<p className="text-xs">Next reward window: <time dateTime={benefit.next_reward_at}>{new Date(benefit.next_reward_at).toLocaleString()}</time></p>}
    {benefit?.last_reward&&<div className="rounded-md bg-muted/40 p-2">
      <p className="text-xs font-medium">Last confirmed reward · <time dateTime={benefit.last_reward.earned_at}>{new Date(benefit.last_reward.earned_at).toLocaleString()}</time></p>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div><dt>Happiness</dt><dd>{signed(benefit.last_reward.happiness)}</dd></div>
        <div><dt>Mood</dt><dd>{signed(benefit.last_reward.mood)}</dd></div>
        <div><dt>Stress</dt><dd>{signed(benefit.last_reward.stress)}</dd></div>
        {benefit.last_reward.fatigue!==undefined&&<div><dt>Fatigue</dt><dd>{signed(benefit.last_reward.fatigue)}</dd></div>}
      </dl>
    </div>}
    <p className="text-xs text-muted-foreground">One reward per character per 24 hours. You can still provide free basic care when rewards are unavailable.</p>
  </section>;
}
