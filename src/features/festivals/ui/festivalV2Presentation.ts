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
