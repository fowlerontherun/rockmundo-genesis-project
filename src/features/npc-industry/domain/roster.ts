export interface RankedArtist {
  artistKey: string;
  name: string;
  rank: number;
  genre?: string;
  country?: string;
}
export function stageRankedRoster(rows: readonly RankedArtist[], sourceUrl: string, sourceDate: string) {
  const url = new URL(sourceUrl);
  if (url.protocol !== "https:" || !/^\d{4}-\d{2}-\d{2}$/.test(sourceDate) || !Number.isFinite(Date.parse(sourceDate)) || new Date(sourceDate).toISOString().slice(0,10)!==sourceDate) throw new Error("Invalid ranking provenance");
  if (rows.length !== 200) throw new Error("Expected exactly 200 ranked artists");
  const keys = new Set<string>(), ranks = new Set<number>();
  return rows.map(row => {
    const key = row.artistKey.trim();
    if (!key || !row.name.trim() || keys.has(key) || ranks.has(row.rank) || !Number.isInteger(row.rank) || row.rank < 1 || row.rank > 200) throw new Error("Invalid or duplicate artist");
    if (row.country && !/^[A-Z]{2}$/.test(row.country)) throw new Error("Invalid country");
    keys.add(key); ranks.add(row.rank);
    return {artist_key:key,display_name:row.name.trim(),source_rank:row.rank,source_url:sourceUrl,source_date:sourceDate,genre:row.genre?.trim() || "Unclassified",home_country_code:row.country ?? null,identity_type:"real" as const,rights_status:"pending" as const,enabled:false,career_state:"resting" as const,fame:0};
  });
}
