interface RadioScopeQuery {
  in(column: string, values: string[]): RadioScopeQuery;
  eq(column: string, value: string): RadioScopeQuery;
  order(column: string, options: { ascending: boolean }): RadioScopeQuery;
  range(from: number, to: number): PromiseLike<{
    data: { song_id: string }[] | null;
    error: unknown;
  }>;
}

interface RadioScopeClient {
  from(table: string): { select(columns: string): RadioScopeQuery };
}

// release_songs also links to releases via album_release_id. Radio singles
// must follow release_id, never the album relationship or an inferred join.
export async function fetchRadioSingleSongIds(
  client: RadioScopeClient,
  songIds: string[],
): Promise<Set<string>> {
  const singles = new Set<string>();
  for (let offset = 0; offset < songIds.length; offset += 100) {
    for (let pageOffset = 0; ; pageOffset += 500) {
      const { data, error } = await client
        .from("release_songs")
        .select("song_id, release:releases!release_songs_release_id_fkey!inner(release_type)")
        .in("song_id", songIds.slice(offset, offset + 100))
        .eq("release.release_type", "single")
        .order("id", { ascending: true })
        .range(pageOffset, pageOffset + 499);
      if (error) throw error;
      for (const song of data ?? []) singles.add(song.song_id);
      if (!data || data.length < 500) break;
    }
  }
  return singles;
}