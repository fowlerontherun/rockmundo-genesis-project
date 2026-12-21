import { gigDisplayStatus } from "@/utils/gigDisplayStatus";

type Venue = { name?: string | null; location?: string | null; venue_type?: string | null; capacity?: number | null; cities?: { name?: string | null; country?: string | null } | null };
type Gig = Parameters<typeof gigDisplayStatus>[0];
export function knownGigNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
export function matchesVenue(venue: Venue, search: string): boolean {
  const query = search.trim().toLocaleLowerCase();
  return !query || [venue.name, venue.location, venue.venue_type?.replaceAll("_", " "), venue.cities?.name, venue.cities?.country].some(value => value?.toLocaleLowerCase().includes(query));
}
export function sortVenueCapacity<T extends Venue>(venues: readonly T[], ascending: boolean): T[] {
  return [...venues].sort((a, b) => {
    const ac = knownGigNumber(a.capacity) ? a.capacity : null;
    const bc = knownGigNumber(b.capacity) ? b.capacity : null;
    if (ac === null || bc === null) return Number(ac === null) - Number(bc === null);
    return ascending ? ac - bc : bc - ac;
  });
}
export type LiveMetric = {label: string; value: number | string | null};
export function liveWorkspaceCounts(gigs: readonly Gig[] | null, now = Date.now()): LiveMetric[] {
  const states = gigs?.map(gig => gigDisplayStatus(gig, now));
  return [
    {label:"Scheduled", value: states?.filter(status => status === "scheduled" || status === "confirmed").length ?? null},
    {label:"Live", value: states?.filter(status => status === "in_progress").length ?? null},
    {label:"Processing results", value: states?.filter(status => status === "processing_outcome").length ?? null},
  ];
}

/** Avoid computing aggregate ratings over an incomplete set of reports. */
export function summarizeGigRatings(ratings: readonly unknown[]): { total: number | null; average: number | null } {
  if (!ratings.length || !ratings.every(knownGigNumber)) return { total: null, average: null };
  const total = ratings.reduce((sum, value) => sum + value, 0);
  return { total, average: total / ratings.length };
}
