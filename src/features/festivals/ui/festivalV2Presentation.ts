/** Group already published and filtered slots without changing their dates, times or conflict rules. */
export function groupFestivalSlots<T extends {festivalDate?: string|null; stageName?: string|null}>(slots: readonly T[]) {
  const days = new Map<string, Map<string,T[]>>();
  for (const slot of slots) {
    const day = slot.festivalDate ?? "";
    const stages = days.get(day) ?? new Map<string,T[]>();
    const stage = slot.stageName?.trim() ?? "";
    const existingKey = [...stages.keys()].find(key => key.toLocaleLowerCase("en-GB") === stage.toLocaleLowerCase("en-GB")) ?? stage;
    stages.set(existingKey,[...(stages.get(existingKey) ?? []),slot]);
    days.set(day,stages);
  }
  return [...days].map(([day,stages]) => ({day,stages:[...stages].map(([stage,slots]) => ({stage,slots}))}));
}

/** A removed or missing provisional stage must not be labelled as a real stage. */
export function provisionalStageLabel(stages: readonly {id:string;name:string;active:boolean}[], stageId: string|null): string {
  if (!stageId) return "Not assigned";
  const stage = stages.find(item => item.id === stageId);
  return stage ? stage.name + (stage.active ? "" : " (inactive)") : "Stage unavailable";
}
