import { ANIMAL_SKILL_PLAN,ANIMAL_SKILL_STAGE_LABELS,ANIMAL_SKILL_ROUTE_LABELS,type AnimalSkillStage } from "./animalSkillPlan";

export function AnimalSkillPlanPreview(){
  const names=new Map(ANIMAL_SKILL_PLAN.map(s=>[s.slug,s.name]));
  return <details className="rounded-md border p-3">
    <summary className="cursor-pointer font-medium">Animal skills roadmap ({ANIMAL_SKILL_PLAN.length})</summary>
    <p className="mt-2 text-sm text-muted-foreground">Planned learning pathways only. Skills, enrolment and XP are not enabled yet.</p>
    {(Object.keys(ANIMAL_SKILL_STAGE_LABELS) as AnimalSkillStage[]).map(stage=><section key={stage} className="mt-4 space-y-2" aria-label={ANIMAL_SKILL_STAGE_LABELS[stage]}>
      <h3 className="font-medium">{ANIMAL_SKILL_STAGE_LABELS[stage]}</h3>
      <div className="grid gap-2 sm:grid-cols-2">{ANIMAL_SKILL_PLAN.filter(s=>s.stage===stage).map(s=><article key={s.slug} className="rounded border p-3 space-y-1">
        <h4 className="text-sm font-medium">{s.name}</h4>
        <p className="text-sm text-muted-foreground">{s.description}</p>
        <p className="text-xs">{s.prerequisites.length?"Requires: "+s.prerequisites.map(p=>(names.get(p.slug)??p.slug)+" level "+p.level).join(", "):"No skill prerequisites"}</p>
        <p className="text-xs text-muted-foreground">Planned learning: {s.routes.map(route=>ANIMAL_SKILL_ROUTE_LABELS[route]).join(", ")}</p>
      </article>)}</div>
    </section>)}
  </details>;
}
