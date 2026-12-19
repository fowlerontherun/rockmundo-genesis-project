/** Read-only helpers for the companion money screen. Amounts are whole currency units (not minor units). */
export interface CompanionLedgerEntry {
  id: string;
  created_at: string;
  description: string | null;
  transaction_category: string | null;
  moneyIn: number;
  moneyOut: number;
}

/** How many ledger entries the companion loads; totals are flagged when this cuts the week short. */
export const COMPANION_LEDGER_LIMIT = 100;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const CATEGORY_LABELS: Record<string, string> = {
  administrative_adjustment: "Adjustment",
  company_operating_expense: "Company running costs",
  company_revenue: "Company income",
  gig_payment: "Gig payment",
  merchandise_production_cost: "Merchandise production",
  merchandise_revenue: "Merchandise sales",
  starting_funds: "Starting funds",
  travel_cost: "Travel",
  travel_tax: "Travel tax",
};

export function ledgerCategoryLabel(category: string | null | undefined): string {
  if (!category) return "Transaction";
  const known = CATEGORY_LABELS[category];
  if (known) return known;
  const words = category.replaceAll("_", " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Transaction";
}

const cents = (value: number) => Math.round(value * 100) / 100;
const amount = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

export interface WeekLedgerSummary {
  moneyIn: number;
  moneyOut: number;
  net: number;
  entries: number;
  /** False when the loaded entries stop before the week does, so totals are a minimum. */
  complete: boolean;
}

export function summariseLedgerWeek(entries: CompanionLedgerEntry[], now: Date, limit = COMPANION_LEDGER_LIMIT): WeekLedgerSummary {
  const since = now.getTime() - WEEK_MS;
  let moneyIn = 0;
  let moneyOut = 0;
  let count = 0;
  let oldest = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    const at = new Date(entry.created_at).getTime();
    if (!Number.isFinite(at)) continue;
    oldest = Math.min(oldest, at);
    if (at < since || at > now.getTime()) continue;
    moneyIn += amount(entry.moneyIn);
    moneyOut += amount(entry.moneyOut);
    count += 1;
  }
  return { moneyIn: cents(moneyIn), moneyOut: cents(moneyOut), net: cents(moneyIn - moneyOut), entries: count, complete: entries.length < limit || oldest < since };
}

export function formatCompanionMoney(value: number | null | undefined, currencyCode = "USD"): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode || "USD", maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
  } catch {
    return value.toLocaleString("en-US");
  }
}
