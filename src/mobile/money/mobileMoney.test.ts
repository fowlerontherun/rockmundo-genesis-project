import { describe, expect, it } from "vitest";
import { formatCompanionMoney, ledgerCategoryLabel, summariseLedgerWeek, type CompanionLedgerEntry } from "./mobileMoney";

const now = new Date("2026-12-19T12:00:00Z");
const entry = (id: string, daysAgo: number, moneyIn: number, moneyOut: number): CompanionLedgerEntry => ({
  id, created_at: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(), description: null, transaction_category: "gig_payment", moneyIn, moneyOut,
});

describe("companion money summary", () => {
  it("totals only the last seven days of money in and out", () => {
    const summary = summariseLedgerWeek([entry("a", 1, 500, 0), entry("b", 3, 0, 120.5), entry("c", 6.9, 10.25, 0), entry("d", 8, 9999, 0)], now);
    expect(summary).toEqual({ moneyIn: 510.25, moneyOut: 120.5, net: 389.75, entries: 3, complete: true });
  });

  it("flags totals as a minimum when the loaded entries stop inside the week", () => {
    const full = [entry("a", 1, 100, 0), entry("b", 2, 100, 0)];
    expect(summariseLedgerWeek(full, now, 2).complete).toBe(false);
    expect(summariseLedgerWeek([...full.slice(0, 1), entry("old", 9, 5, 0)], now, 2).complete).toBe(true);
  });

  it("ignores invalid amounts and dates instead of corrupting totals", () => {
    const bad = [{ ...entry("a", 1, Number.NaN, -50) }, { ...entry("b", 1, 40, 0), created_at: "not a date" }, entry("c", 1, 25, 5)];
    expect(summariseLedgerWeek(bad, now)).toMatchObject({ moneyIn: 25, moneyOut: 5, net: 20, entries: 2 });
  });

  it("labels known and unknown categories and formats money", () => {
    expect(ledgerCategoryLabel("gig_payment")).toBe("Gig payment");
    expect(ledgerCategoryLabel("royalty_payout")).toBe("Royalty payout");
    expect(ledgerCategoryLabel(null)).toBe("Transaction");
    expect(formatCompanionMoney(1234)).toBe("$1,234");
    expect(formatCompanionMoney(12.5)).toBe("$12.50");
    expect(formatCompanionMoney(null)).toBe("—");
  });
});
