/** Coverage of a paid booking's character-scoped diary projection. */
export function missingRecordingParticipants(
  expectedProfiles: readonly string[],
  rows: readonly { profile_id: string | null; status: string | null }[],
): string[] {
  const eligibleStatuses = new Set(["scheduled", "in_progress", "completed"]);
  const present = new Set(rows
    .filter(row => row.profile_id && row.status && eligibleStatuses.has(row.status))
    .map(row => row.profile_id));
  return [...new Set(expectedProfiles)].filter(id => !id || !present.has(id));
}
