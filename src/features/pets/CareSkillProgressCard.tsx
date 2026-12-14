import { ANIMAL_SKILL_PLAN } from "./animalSkillPlan";
import type { CareSkillStatus } from "./careSkillStatus";

export function CareSkillProgressCard({data}:{data?:CareSkillStatus}){
  return <section aria-label="Animal skill progress" className="space-y-3 rounded-md border p-3">
    <h3 className="font-medium">Animal skill progress</h3>
    {!data?<p className="text-sm text-muted-foreground">Skill progress unavailable — refresh to check.</p>:<>
      <p className="text-sm text-muted-foreground">{data.rewards_enabled?"Eligible completed care can develop animal skills.":"Care skill XP is not enabled."}</p>
      {data.skills.map(s=>{
        const plan=ANIMAL_SKILL_PLAN.find(p=>p.slug===s.slug)!;
        return <article key={s.slug} className="space-y-1 rounded border p-2">
          <div className="flex flex-wrap justify-between gap-2"><h4 className="text-sm font-medium">{plan.name}</h4>
            <span className="text-xs">{s.status==="disabled"?"Not enabled":s.status==="locked"?"Locked":s.status==="mastered"?"Max level":s.status==="learning"?"Learning":"Not started"}</span></div>
          {s.progress&&<><p className="text-sm">Level {s.progress.level} / {s.max_level}</p>
            {s.progress.required_xp>0&&<><progress aria-label={plan.name+" XP"} className="w-full" value={s.progress.xp} max={s.progress.required_xp}/>
              <p className="text-xs">{s.progress.xp.toLocaleString()} / {s.progress.required_xp.toLocaleString()} XP</p></>}</>}
          {s.status==="locked"&&<p className="text-xs">Requirements: {plan.prerequisites.map(p=>(ANIMAL_SKILL_PLAN.find(a=>a.slug===p.slug)?.name??p.slug)+" level "+p.level).join(", ")||"Server eligibility checks"}</p>}
        </article>;
      })}
      <p className="text-xs text-muted-foreground">Levels and XP are read from existing character skill progress, not estimated from care clicks.</p>
    </>}
  </section>;
}
