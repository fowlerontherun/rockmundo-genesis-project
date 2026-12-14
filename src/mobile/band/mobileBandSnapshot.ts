export interface CompanionBand {
  id: string;
  name: string;
  status: string;
  fame: number | null;
  total_fans: number | null;
  performance_count: number | null;
}

export interface CompanionMembership {
  band_id: string;
  member_status: string | null;
  bands: CompanionBand | null;
}

export interface CompanionGig {
  id: string;
  band_id: string;
  scheduled_date: string;
  scheduled_end?: string | null;
  result_ready_at?: string | null;
  status: string | null;
  setlist_id?: string | null;
  tour_id?: string | null;
  tickets_sold: number | null;
  predicted_tickets: number | null;
  venues: {
    name: string;
    capacity: number | null;
    location: string | null;
    cities: { id?: string; name: string; timezone: string | null } | null;
  } | null;
}

export interface CompanionGigOutcome {
  id: string;
  band_id: string;
  gig_id: string | null;
  venue_name: string | null;
  performance_grade: string | null;
  actual_attendance: number | null;
  fame_gained: number | null;
  created_at: string;
}

/** A character's active membership is the sole source for the selectable bands. */
export function eligibleCompanionBands(memberships: CompanionMembership[]): CompanionBand[] {
  const seen = new Set<string>();
  return memberships
    .filter((membership) => membership.member_status === "active" &&
      membership.bands && membership.bands.status !== "disbanded")
    .map((membership) => membership.bands!)
    .filter((band) => !seen.has(band.id) && !!seen.add(band.id));
}

export function ticketForecastProgress(gig: Pick<CompanionGig, "tickets_sold" | "predicted_tickets">) {
  const sold = gig.tickets_sold;
  const forecast = gig.predicted_tickets;
  const validSold = typeof sold === "number" && Number.isFinite(sold) && sold >= 0;
  const validForecast = typeof forecast === "number" && Number.isFinite(forecast) && forecast >= 1;
  const soldTickets = validSold ? Math.floor(sold) : null;
  const forecastTickets = validForecast ? Math.floor(forecast) : null;
  return {
    sold: soldTickets,
    forecast: forecastTickets,
    percent: soldTickets !== null && forecastTickets !== null ? Math.min(100, Math.round(soldTickets / forecastTickets * 100)) : null,
    forecastReached: soldTickets !== null && forecastTickets !== null && soldTickets >= forecastTickets,
  };
}

export function upcomingCompanionGigs(gigs: CompanionGig[], now: Date): CompanionGig[] {
  return gigs.filter((gig) => ["scheduled", "confirmed", "in_progress"].includes(gig.status ?? "") &&
      Number.isFinite(Date.parse(gig.scheduled_date)) &&
      (gig.status === "in_progress" || Date.parse(gig.scheduled_date) >= now.getTime()))
    .sort((a, b) => Date.parse(a.scheduled_date) - Date.parse(b.scheduled_date));
}
