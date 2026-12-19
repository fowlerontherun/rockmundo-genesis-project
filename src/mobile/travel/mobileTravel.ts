/** Read-only helpers for the companion travel screen. */
export interface CompanionTrip {
  id: string;
  status: string | null;
  transport_type: string | null;
  scheduled_departure_time: string | null;
  departure_time: string | null;
  arrival_time: string | null;
  from_city: { name: string; country: string | null } | null;
  to_city: { name: string; country: string | null } | null;
}

const time = (value: string | null | undefined) => {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
};
export const tripDeparture = (trip: CompanionTrip) => time(trip.scheduled_departure_time) ?? time(trip.departure_time);
export const tripArrival = (trip: CompanionTrip) => time(trip.arrival_time);

/** A trip is current while it is booked or under way and has not yet reached its recorded arrival time. */
export function splitTrips(trips: CompanionTrip[], now: Date): { current: CompanionTrip[]; past: CompanionTrip[] } {
  const at = now.getTime();
  const live = (trip: CompanionTrip) => {
    const arrival = tripArrival(trip);
    return (trip.status === "scheduled" || trip.status === "in_progress") && arrival !== null && arrival > at;
  };
  const visible = trips.filter((trip) => trip.status !== "cancelled");
  return {
    current: visible.filter(live).sort((a, b) => (tripDeparture(a) ?? 0) - (tripDeparture(b) ?? 0)),
    past: visible.filter((trip) => !live(trip)).sort((a, b) => (tripArrival(b) ?? 0) - (tripArrival(a) ?? 0)).slice(0, 5),
  };
}

export function formatCountdown(ms: number): string {
  if (!Number.isFinite(ms) || ms < 60_000) return "under a minute";
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

export function tripPhase(trip: CompanionTrip, now: Date): { label: string; travelling: boolean } {
  const at = now.getTime();
  const departure = tripDeparture(trip);
  const arrival = tripArrival(trip);
  if (departure !== null && at < departure) return { label: `Departs in ${formatCountdown(departure - at)}`, travelling: false };
  if (arrival !== null && at < arrival) return { label: `Arrives in ${formatCountdown(arrival - at)}`, travelling: true };
  return { label: trip.status === "completed" ? "Arrived" : "Arrival being confirmed", travelling: false };
}

export function transportLabel(type: string | null | undefined): string {
  const words = (type ?? "").replaceAll("_", " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Travel";
}
