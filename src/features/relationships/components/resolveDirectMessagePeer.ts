/** A retained dialog must not reinterpret an old pair as the new active character. */
export function resolveDirectMessagePeer(channel: string, profileId: string | null | undefined, accountMatches: boolean): string | null {
  if (!accountMatches || !profileId || !channel.startsWith("dm:")) return null;
  const participants = channel.slice(3).split(":");
  if (participants.length !== 2 || participants.some(id => !id) || participants[0] === participants[1] || !participants.includes(profileId)) return null;
  return participants.find(id => id !== profileId) ?? null;
}
