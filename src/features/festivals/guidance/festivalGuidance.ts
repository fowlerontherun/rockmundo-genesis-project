/**
 * Plain-language guidance for Festival owners, bands and attendees.
 * Everything here is display-only: it reads state the server already decided
 * and never changes eligibility, money or results.
 */

const DAY = 86_400_000;
const dateKey = (value: string | null | undefined) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
const dayNumber = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY);

export const todayDateKey = (now = new Date()) =>
  [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");

/** Today's calendar date in the Festival city's zone; falls back to UTC for an unknown zone. */
export function festivalLocalToday(timezone: string | null, now = new Date()): string {
  const format = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try { return format(timezone || "UTC"); } catch { return format("UTC"); }
}

export type FestivalTiming = "unscheduled" | "upcoming" | "live" | "finished";

export interface FestivalCountdown {
  timing: FestivalTiming;
  label: string;
  daysToGo: number | null;
}

/** Whole-day countdown between calendar dates; missing or broken dates never claim a date. */
export function festivalCountdown(
  startsOn: string | null | undefined,
  endsOn: string | null | undefined,
  today: string,
): FestivalCountdown {
  const start = dateKey(startsOn);
  const now = dateKey(today);
  if (!start || !now || !Number.isFinite(dayNumber(start))) {
    return { timing: "unscheduled", label: "Dates not set yet", daysToGo: null };
  }
  const end = dateKey(endsOn) ?? start;
  const toStart = dayNumber(start) - dayNumber(now);
  if (toStart > 1) return { timing: "upcoming", label: `Starts in ${toStart} days`, daysToGo: toStart };
  if (toStart === 1) return { timing: "upcoming", label: "Starts tomorrow", daysToGo: 1 };
  if (dayNumber(end) < dayNumber(now)) return { timing: "finished", label: "Finished", daysToGo: null };
  const total = Math.max(1, dayNumber(end) - dayNumber(start) + 1);
  const day = Math.min(total, 1 - toStart);
  return {
    timing: "live",
    label: total > 1 ? `On now · day ${day} of ${total}` : "On today",
    daysToGo: 0,
  };
}

export type OwnerStepSection = "plan" | "lineup" | "tickets" | "live" | "results" | "editions";

export interface OwnerNextStep {
  title: string;
  body: string;
  actionLabel: string;
  section: OwnerStepSection;
}

export interface OwnerEditionState {
  status: string;
  planningStatus: string;
  readinessScore: number;
  planReady: boolean;
}

/**
 * One next action for the owner. While the plan is unfinished every other
 * section is locked, so the step must point at the plan and nowhere else.
 */
export function ownerNextStep(edition: OwnerEditionState | null, canPlanNext: boolean): OwnerNextStep {
  if (!edition) {
    return canPlanNext
      ? { title: "Plan this year's Festival", body: "Nothing is being planned yet. Start the next annual Festival when you are ready.", actionLabel: "Plan next annual Festival", section: "editions" }
      : { title: "No Festival to plan right now", body: "You can look back at previous years while you wait for the next planning window.", actionLabel: "View previous results", section: "editions" };
  }
  if (!edition.planReady) {
    return {
      title: edition.planningStatus === "not_started" ? "Start your Festival plan" : "Finish your Festival plan",
      body: `Your plan is ${edition.readinessScore}% ready. Line-up, tickets and the live event unlock once it is saved and ready.`,
      actionLabel: edition.planningStatus === "not_started" ? "Start the plan" : "Continue the plan",
      section: "plan",
    };
  }
  switch (edition.status) {
    case "concept":
    case "planning":
    case "applications_open":
    case "booking":
      return { title: "Build your line-up", body: "Review applications, invite acts and confirm who is playing.", actionLabel: "Open line-up", section: "lineup" };
    case "announced":
      return { title: "Set tickets and budget", body: "Check your prices and budget so fans can start buying.", actionLabel: "Open tickets & budget", section: "tickets" };
    case "on_sale":
      return { title: "Tickets are on sale", body: "Keep an eye on sales and your budget before the gates open.", actionLabel: "Check tickets & budget", section: "tickets" };
    case "setup":
      return { title: "Get ready to open", body: "Everything is booked. Open the run screen to see what is left before the gates open.", actionLabel: "Open run Festival", section: "live" };
    case "live":
      return { title: "Your Festival is live", body: "Follow the event as it happens.", actionLabel: "Go to live Festival", section: "live" };
    case "settling":
      return { title: "Results are being worked out", body: "The Festival has finished. Final attendance and profit will appear shortly.", actionLabel: "Open run Festival", section: "live" };
    case "postponed":
      return { title: "Choose new dates", body: "This Festival is postponed. Pick new dates in the plan to carry on.", actionLabel: "Open the plan", section: "plan" };
    default:
      return { title: "Continue your Festival", body: "Open the plan to see where things stand.", actionLabel: "Open the plan", section: "plan" };
  }
}

export type DirectoryFilter = "all" | "on_sale" | "mine";
export const DIRECTORY_FILTERS: readonly DirectoryFilter[] = ["all", "on_sale", "mine"];

export interface DirectoryFestival {
  id: string;
  name: string;
  city: string;
  country: string;
  startsAt: string;
  endsAt?: string | null;
  launchStatus: string;
  soldOut: boolean;
  ticketSales?: { admissionTicketAllocation: number; admissionTicketsAvailable: number } | null;
  lineup?: { artistName: string }[] | null;
}

/** An upgrade can remain available after the last admission sells. */
export function admissionsSoldOut(festival: {
  soldOut: boolean;
  ticketSales?: { admissionTicketAllocation: number; admissionTicketsAvailable: number } | null;
}) {
  const sales = festival.ticketSales;
  return festival.soldOut || Boolean(sales && sales.admissionTicketAllocation > 0 && sales.admissionTicketsAvailable === 0);
}

const hasEnded = (festival: DirectoryFestival, now: number) => {
  const end = Date.parse(festival.endsAt ?? festival.startsAt);
  return Number.isFinite(end) && end < now;
};

/**
 * Search matches the festival, its location or any announced act. Festivals
 * still to come are listed soonest first; finished ones follow, newest first.
 */
export function filterDirectoryFestivals<T extends DirectoryFestival>(
  festivals: readonly T[],
  options: { query: string; filter: DirectoryFilter; myFestivalIds: ReadonlySet<string>; now?: number },
): T[] {
  const needle = options.query.trim().toLowerCase();
  const now = options.now ?? Date.now();
  const start = (festival: T) => Date.parse(festival.startsAt) || Infinity;
  return festivals
    .filter((festival) => {
      if (options.filter === "on_sale" && (festival.launchStatus !== "tickets_on_sale" || admissionsSoldOut(festival) || hasEnded(festival, now))) return false;
      if (options.filter === "mine" && !options.myFestivalIds.has(festival.id)) return false;
      if (!needle) return true;
      return [festival.name, festival.city, festival.country, ...(festival.lineup ?? []).map((act) => act.artistName)]
        .some((value) => (value ?? "").toLowerCase().includes(needle));
    })
    .sort((left, right) => {
      const leftEnded = hasEnded(left, now);
      const rightEnded = hasEnded(right, now);
      if (leftEnded !== rightEnded) return leftEnded ? 1 : -1;
      return (leftEnded ? start(right) - start(left) : start(left) - start(right)) || left.name.localeCompare(right.name);
    });
}

const LAUNCH_LABELS: Record<string, string> = {
  launched: "Announced",
  tickets_on_sale: "Tickets on sale",
  sales_paused: "Sales paused",
  sales_closed: "Sales closed",
  cancelled_before_event: "Cancelled",
};

export const festivalSaleLabel = (launchStatus: string, soldOut: boolean) =>
  soldOut ? "Sold out" : LAUNCH_LABELS[launchStatus] ?? "Coming soon";

export interface ArtistInboxCounts { invitations: number; offers: number; applications: number }

/** Counts only items that are waiting on the act, not on the organiser. */
export function artistWaitingCounts(
  rows: { invitations: readonly string[]; offers: readonly string[]; applications: readonly string[] },
): ArtistInboxCounts {
  return {
    invitations: rows.invitations.filter((status) => status === "sent" || status === "viewed").length,
    offers: rows.offers.filter((status) => status === "sent" || status === "countered").length,
    applications: rows.applications.filter((status) => status === "offer_pending").length,
  };
}
