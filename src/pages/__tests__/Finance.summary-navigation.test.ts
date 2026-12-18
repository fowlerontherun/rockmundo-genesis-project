import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const finance = readFileSync("src/pages/Finances.tsx", "utf8");
const banking = readFileSync("src/pages/Banking.tsx", "utf8");

describe("Finance summary navigation", () => {
  it("retains every finance detail view behind a single set of summary tabs", () => {
    const tabs = [...finance.matchAll(/<SummaryTab tab="([^"]+)"/g)].map(match => match[1]);
    expect(tabs).toHaveLength(11);
    expect(new Set(tabs).size).toBe(11);
    for (const tab of ["overview", "personal", "bands", "investments", "loans", "obligations", "charity", "sponsorships", "city", "transactions", "ledger"]) {
      expect(tabs).toContain(tab);
      expect(finance).toContain(`<TabsContent value="${tab}"`);
    }
    expect(finance).not.toContain("<OverviewPanel");
    expect(finance).not.toContain("<TabsTrigger");
  });

  it("keeps personal wealth separate and uses the canonical currency", () => {
    expect(finance).toContain("band treasuries excluded");
    expect(finance).toContain("formatMoney(summary.netWorth, summary.currencyCode)");
    expect(finance).toContain("formatMoney(summary.totalLoans, summary.currencyCode)");
    expect(finance).toContain("<OtherCurrencyBalancesPanel");
  });

  it("preserves banking deep links and loads statements on demand", () => {
    for (const tab of ["accounts", "goals", "statements", "band"]) {
      expect(banking).toContain(`<SummaryTab tab="${tab}"`);
      expect(banking).toContain(`<TabsContent value="${tab}"`);
    }
    expect(banking).toContain('params.get("tab")');
    expect(banking).toContain('enabled: !!profileId && tab === "statements"');
    expect(banking).toContain('queryKey: ["banking-statement-history", profileId, statementPage]');
  });

  it("does not convert missing banking summary values to zero", () => {
    expect(banking).toContain('Number.isFinite(amountMinor)');
    expect(banking).toContain('money(summary?.cashMinor)');
    expect(banking).not.toContain('summary?.cashMinor ?? 0');
  });
});
