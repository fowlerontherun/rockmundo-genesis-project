export type NightclubRoom = { id: string; name: string; expiresAt: string | null };

export function availableNightclubRooms(
  presence: ReadonlyArray<{ club_id: string; expires_at: string | null }>,
  clubs: ReadonlyArray<{ id: string; name: string }>,
  now: number,
): NightclubRoom[] {
  const names = new Map(clubs.map(club => [club.id, club.name]));
  const seen = new Set<string>();
  return presence.flatMap(row => {
    const name = names.get(row.club_id);
    if (!name || seen.has(row.club_id) || (row.expires_at !== null && !(Date.parse(row.expires_at) > now))) return [];
    seen.add(row.club_id);
    return [{ id: row.club_id, name, expiresAt: row.expires_at }];
  });
}
