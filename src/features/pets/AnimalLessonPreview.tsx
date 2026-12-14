import { ANIMAL_LESSONS } from "./animalLessons";
import { ANIMAL_SKILL_PLAN } from "./animalSkillPlan";
export function AnimalLessonPreview(){
  return <details className="rounded-md border p-3">
    <summary className="cursor-pointer font-medium">PooTube animal lessons ({ANIMAL_LESSONS.length})</summary>
    <p className="mt-2 text-sm text-muted-foreground">Fictional in-game lesson previews. Watching and XP are not enabled.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">{ANIMAL_LESSONS.map(l=><article key={l.key} className="space-y-1 rounded border p-3">
      <h3 className="font-medium text-sm">{l.title}</h3>
      <p className="text-xs">{ANIMAL_SKILL_PLAN.find(s=>s.slug===l.slug)?.name} · {l.minutes} minutes</p>
      <p className="text-sm text-muted-foreground">{l.description}</p>
      <ul className="list-disc pl-4 text-xs">{l.topics.map(t=><li key={t}>{t}</li>)}</ul>
    </article>)}</div>
  </details>;
}
