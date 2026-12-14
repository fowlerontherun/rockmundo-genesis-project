type RehearsalStatusRow = { status: string; scheduled_start: string; scheduled_end: string };
export function partitionRehearsals<T extends RehearsalStatusRow>(rows: T[]) {
  const completed = rows.filter(row => row.status === "completed");
  const history = rows.filter(row => ["completed", "cancelled", "failed", "missed"].includes(row.status));
  const active = rows.filter(row => !["completed", "cancelled", "failed", "missed"].includes(row.status))
    .sort((a,b) => Date.parse(a.scheduled_start) - Date.parse(b.scheduled_start));
  return { completed, history, active };
}
export function rehearsalStatusLabel(row: RehearsalStatusRow, now: number) {
  if (["scheduled", "in_progress"].includes(row.status) && Date.parse(row.scheduled_end) <= now) return "Awaiting outcome";
  return row.status.replaceAll("_", " ");
}
