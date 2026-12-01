/** Voluntary prompts for a quiet World Chat. Selecting one only fills the draft. */
export const WORLD_CHAT_STARTERS = [
  "What's everyone working on in RockMundo?",
  "Any tips for finishing a first song?",
  "Which music genre should I try next?",
] as const;

const QUIET_ROOM_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldOfferWorldChatStarters(
  channelKey: string | null,
  lastMessageAt: string | null,
  nowMs = Date.now(),
): boolean {
  if (channelKey !== "world") return false;
  if (!lastMessageAt) return true;

  const lastMessageMs = Date.parse(lastMessageAt);
  return Number.isFinite(lastMessageMs) && nowMs - lastMessageMs >= QUIET_ROOM_THRESHOLD_MS;
}
