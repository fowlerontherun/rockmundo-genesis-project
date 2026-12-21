export function worldNumber(value: unknown, suffix = "", fractionDigits?: number): string {
  return typeof value === "number" && Number.isFinite(value) ? (fractionDigits == null ? value.toLocaleString() : value.toFixed(fractionDigits)) + suffix : "—";
}
export function matchesWorldSearch(search: string, values: readonly unknown[]): boolean {
  const query = search.trim().toLocaleLowerCase();
  return !query || values.some(value => typeof value === "string" && value.replace(/_/g," ").toLocaleLowerCase().includes(query));
}
type CityOrder = {name:string; population?:number|null; music_scene?:number|null};
export function cityDirectoryOrder<T extends CityOrder>(cities: readonly T[], sort: "name"|"population"|"music_scene"): T[] {
  return [...cities].sort((a,b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    const x = a[sort], y = b[sort];
    const xKnown = typeof x === "number" && Number.isFinite(x), yKnown = typeof y === "number" && Number.isFinite(y);
    if (!xKnown || !yKnown) return Number(yKnown)-Number(xKnown) || a.name.localeCompare(b.name);
    return Number(y)-Number(x) || a.name.localeCompare(b.name);
  });
}
/** A stale selection cannot enable queries for a band absent from the active character's roster. */
export function allowedBandId(bands: readonly {id:string}[], selected: string | null): string | null {
  return bands.some(band => band.id === selected) ? selected : bands[0]?.id ?? null;
}
