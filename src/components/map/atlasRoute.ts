type Stop = { id: string; latitude?: number | null; longitude?: number | null };

export function hasAtlasCoordinates(city: Stop | undefined): city is Stop & { latitude: number; longitude: number } {
  return !!city && city.latitude != null && city.longitude != null &&
    Number.isFinite(city.latitude) && Number.isFinite(city.longitude) &&
    Math.abs(city.latitude) <= 90 && Math.abs(city.longitude) <= 180;
}

/** A missing stop must never turn two non-adjacent gigs into a direct leg. */
export function atlasRouteCoordinates(cities: readonly Stop[], ids: readonly string[]): [number, number][] {
  if (!ids.length) return [];
  const index = new Map(cities.map(city => [city.id, city]));
  const coordinates: [number, number][] = [];
  for (const id of ids) {
    const city = index.get(id);
    if (!hasAtlasCoordinates(city)) return [];
    coordinates.push([city.longitude, city.latitude]);
  }
  return coordinates;
}
