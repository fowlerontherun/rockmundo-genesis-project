type VisiblePresence = { profile_id: string; activity?: string };
const ACTIVITIES = new Set(["Songwriting", "Recording", "Rehearsing", "Tour planning", "Performing", "Travelling", "Learning"]);

export function privateConversationPresence(input: {
  rows?: readonly VisiblePresence[];
  viewerId: string | null;
  activeProfileId: string | null;
  targetId: string;
  ready: boolean;
  group: boolean;
}): string | null {
  if (!input.ready || input.group || !input.viewerId || input.activeProfileId !== input.viewerId || input.targetId === input.viewerId) return null;
  const target = input.rows?.find(row => row.profile_id === input.targetId);
  // Absence is ambiguous: hidden, offline, capped directory or unavailable.
  if (!target) return null;
  return target.activity && ACTIVITIES.has(target.activity) ? `Recently online · ${target.activity}` : "Recently online";
}
